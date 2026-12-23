import { beforeEach, describe, expect, test } from "bun:test";
import * as rpcRoute from "../../src/app/api/rpc/route";
import * as platformConfig from "../../src/app/api/platform/config/route";
import * as rolesRoute from "../../src/app/api/admin/roles/route";
import * as db from "../../src/lib/db";
import { OWNER, OTHER, THIRD, OWNER_ACCOUNT, OTHER_ACCOUNT, req, loginWith, claimFixtureAsOwner, body } from "../helpers";

beforeEach(() => {
  db.resetDb();
  claimFixtureAsOwner();
});

const rpc = (method: string, params: unknown[] = []) =>
  rpcRoute.POST(req("/api/rpc", "POST", { jsonrpc: "2.0", id: 1, method, params }));

describe("JSON-RPC proxy (/api/rpc)", () => {
  test("eth_accounts / eth_requestAccounts are answered locally as empty arrays (node accounts never exposed)", async () => {
    for (const method of ["eth_accounts", "eth_requestAccounts"]) {
      const res = await rpc(method);
      expect(res.status).toBe(200);
      const j = await body(res);
      expect(j.result).toEqual([]);
    }
  });

  test("eth_syncing is answered locally", async () => {
    const res = await rpc("eth_syncing");
    expect(res.status).toBe(200);
    const j = await body(res);
    expect(j.result).toBe(false);
  });

  test("blocks signing / account / admin RPC methods with 403", async () => {
    for (const method of ["eth_sendTransaction", "personal_sign", "eth_sign", "evm_snapshot", "anvil_setBalance", "wallet_addEthereumChain", "hardhat_impersonateAccount"]) {
      const res = await rpc(method, []);
      expect(res.status).toBe(403);
      await res.text();
    }
  });

  test("rejects batches larger than 20 and oversized/invalid payloads", async () => {
    const batch = Array.from({ length: 21 }, (_, i) => ({ jsonrpc: "2.0", id: i, method: "eth_chainId", params: [] }));
    const tooBig = await rpcRoute.POST(req("/api/rpc", "POST", batch));
    expect(tooBig.status).toBe(400);
    await tooBig.text();

    const invalid = await rpcRoute.POST(new Request("http://localhost:3000/api/rpc", { method: "POST", body: "not json" }));
    expect(invalid.status).toBe(400);
    await invalid.text();
  });

  test("forwards allowed read methods to the node (or 503 when node is unreachable)", async () => {
    const res = await rpc("eth_chainId");
    // In unit tests RPC_URL is not configured → proxy attempts upstream and fails with 503 JSON-RPC error
    expect([200, 503]).toContain(res.status);
    const j = await body(res);
    expect(j.jsonrpc).toBe("2.0");
  });
});

describe("admin RBAC + two-person approval", () => {
  test("owner can grant roles; admin-role wallet needs owner approval for config changes", async () => {
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const adminCookie = await loginWith(OTHER_ACCOUNT);
    const thirdCookie = await loginWith((await import("../helpers")).THIRD_ACCOUNT);

    // Grant OTHER the `admin` role (owner only)
    const grant = await rolesRoute.POST(req("/api/admin/roles", "POST", { address: OTHER, role: "admin" }, ownerCookie));
    expect(grant.status).toBe(200);
    const grantBody = await body(grant);
    expect(grantBody.roles[OTHER.toLowerCase()]).toBe("admin");

    // non-owner cannot grant roles (THIRD has no role → 403)
    const forbiddenGrant = await rolesRoute.POST(req("/api/admin/roles", "POST", { address: THIRD, role: "owner" }, thirdCookie));
    expect(forbiddenGrant.status).toBe(403);
    await forbiddenGrant.text();

    // Admin (non-owner) requests a fee change → 202 pending approval, no immediate change
    const feeBefore = db.db.platformFeeBps;
    const request = await platformConfig.PATCH(req("/api/platform/config", "PATCH", { platformFeeBps: 123 }, adminCookie));
    expect(request.status).toBe(202);
    const reqBody = await body(request);
    expect(reqBody.pending).toBe(true);
    expect(reqBody.approval.status).toBe("pending");
    expect(db.db.platformFeeBps).toBe(feeBefore);

    // The requester cannot approve their own request
    const selfApprove = await platformConfig.PATCH(
      req("/api/platform/config", "PATCH", { approvalId: reqBody.approval.id, decision: "approved" }, adminCookie)
    );
    expect(selfApprove.status).toBe(403);
    await selfApprove.text();

    // Owner approves → fee applied
    const approve = await platformConfig.PATCH(
      req("/api/platform/config", "PATCH", { approvalId: reqBody.approval.id, decision: "approved" }, ownerCookie)
    );
    expect(approve.status).toBe(200);
    await approve.text();
    expect(db.db.platformFeeBps).toBe(123);

    // Owner can change directly
    const direct = await platformConfig.PATCH(req("/api/platform/config", "PATCH", { platformFeeBps: feeBefore }, ownerCookie));
    expect(direct.status).toBe(200);
    await direct.text();
    expect(db.db.platformFeeBps).toBe(feeBefore);

    expect(OWNER.toLowerCase()).not.toBe(OTHER.toLowerCase());
  });

  test("last owner cannot be removed; owner can grant a second owner first", async () => {
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    // db.adminRoles has OWNER as owner (from claimFixtureAsOwner)
    const removeLast = await rolesRoute.POST(req("/api/admin/roles", "POST", { address: OWNER, role: null }, ownerCookie));
    expect(removeLast.status).toBe(409);
    await removeLast.text();
    const grantOwner = await rolesRoute.POST(req("/api/admin/roles", "POST", { address: OTHER, role: "owner" }, ownerCookie));
    expect(grantOwner.status).toBe(200);
    await grantOwner.text();
    const nowAllowed = await rolesRoute.POST(req("/api/admin/roles", "POST", { address: OWNER, role: null }, ownerCookie));
    // self-revoke is blocked with 409
    expect(nowAllowed.status).toBe(409);
    await nowAllowed.text();
    expect(db.getAdminRole(OTHER)).toBe("owner");
  });

  test("viewer role cannot mutate config", async () => {
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const viewerCookie = await loginWith(OTHER_ACCOUNT);
    await rolesRoute.POST(req("/api/admin/roles", "POST", { address: OTHER, role: "viewer" }, ownerCookie)).then((r) => r.text());
    const denied = await platformConfig.PATCH(req("/api/platform/config", "PATCH", { platformFeeBps: 100 }, viewerCookie));
    expect(denied.status).toBe(403);
    await denied.text();
  });
});
