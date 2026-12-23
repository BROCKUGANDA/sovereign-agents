import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import * as migrateRoute from "../../src/app/api/admin/genesis/migrate-v2/route";
import * as claimRoute from "../../src/app/api/agents/[id]/migration-claim/route";
import * as db from "../../src/lib/db";
import { setDeployment } from "../../src/lib/chain/server";
import { OWNER, OTHER, OWNER_ACCOUNT, OTHER_ACCOUNT, req, P, loginWith, claimFixtureAsOwner, body } from "../helpers";

const ID = `0x${"ab".repeat(20)}`;
function fakeDeployment(version: 1 | 2) {
  return {
    chainId: 31337,
    name: "Sovereign Devnet",
    rpcUrl: "http://127.0.0.1:8545",
    explorerUrl: "",
    deployedAt: new Date().toISOString(),
    deployer: OWNER,
    identityVersion: version,
    voucherSigner: OWNER,
    legacyDeployments: [],
    contracts: { identity: ID, assets: ID, marketplace: ID, auction: ID, license: ID, delegation: ID, fees: ID },
  } as const;
}

beforeEach(() => {
  db.resetDb();
  claimFixtureAsOwner();
  setDeployment(null);
});

afterEach(() => {
  setDeployment(null);
});

describe("V1 → V2 migration API", () => {
  test("admin migration status is role-gated and reports legacy V1 migrationRequired", async () => {
    const unauth = await migrateRoute.GET(req("/api/admin/genesis/migrate-v2"));
    expect(unauth.status).toBe(401);
    await unauth.text();

    const otherCookie = await loginWith(OTHER_ACCOUNT);
    const forbidden = await migrateRoute.GET(req("/api/admin/genesis/migrate-v2", "GET", undefined, otherCookie));
    expect(forbidden.status).toBe(403);
    await forbidden.text();

    setDeployment(fakeDeployment(1) as never);
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const status = await migrateRoute.GET(req("/api/admin/genesis/migrate-v2", "GET", undefined, ownerCookie));
    expect(status.status).toBe(200);
    const j = await body(status);
    expect(j.deployed).toBe(true);
    expect(j.chain.identityVersion).toBe(1);
    expect(j.chain.migrationRequired).toBe(true);
    expect(j.summary.pending).toBe(0);
  });

  test("only the owner can invoke migration; an already-V2 deployment is an idempotent no-op", async () => {
    const otherCookie = await loginWith(OTHER_ACCOUNT);
    const forbidden = await migrateRoute.POST(req("/api/admin/genesis/migrate-v2", "POST", {}, otherCookie));
    expect(forbidden.status).toBe(403);
    await forbidden.text();

    setDeployment(fakeDeployment(2) as never);
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const res = await migrateRoute.POST(req("/api/admin/genesis/migrate-v2", "POST", {}, ownerCookie));
    expect(res.status).toBe(200);
    const j = await body(res);
    expect(j.migrated).toBe(false);
    expect(j.alreadyV2).toBe(true);
    expect(j.toIdentity.toLowerCase()).toBe(ID);
  });

  test("migration claim preparation requires a session, ownership, and a migrated V2 chain with a legacy token", async () => {
    const unauth = await claimRoute.POST(req("/api/agents/ag-atlas/migration-claim", "POST", {}), P({ id: "ag-atlas" }));
    expect(unauth.status).toBe(401);
    await unauth.text();

    const otherCookie = await loginWith(OTHER_ACCOUNT);
    // Active chain is unset in this test: clearly rejected, no fabricated voucher.
    const noChain = await claimRoute.POST(req("/api/agents/ag-atlas/migration-claim", "POST", {}, otherCookie), P({ id: "ag-atlas" }));
    expect(noChain.status).toBe(409);
    await noChain.text();

    // Legacy V1 active chain must refuse claims until migration runs.
    setDeployment(fakeDeployment(1) as never);
    const atlas = db.getAgentById("ag-atlas")!;
    atlas.status = "minted";
    atlas.owner = OTHER;
    atlas.contract = `0x${"cd".repeat(20)}`;
    atlas.tokenId = "4";
    atlas.chainId = 31337;
    const onV1 = await claimRoute.POST(req("/api/agents/ag-atlas/migration-claim", "POST", {}, otherCookie), P({ id: "ag-atlas" }));
    expect(onV1.status).toBe(409);
    const onV1J = await body(onV1);
    expect(onV1J.detail).toMatch(/V1|migrate/i);

    // Migrated V2 chain: owner gets a signed voucher; status endpoint reports the pending claim.
    setDeployment(fakeDeployment(2) as never);
    const prepared = await claimRoute.POST(req("/api/agents/ag-atlas/migration-claim", "POST", {}, otherCookie), P({ id: "ag-atlas" }));
    expect(prepared.status).toBe(201);
    const pj = await body(prepared);
    expect(pj.claim.status).toBe("pending");
    expect(pj.voucher.verifyingContract.toLowerCase()).toBe(ID);
    expect(pj.voucher.recipient.toLowerCase()).toBe(OTHER.toLowerCase());
    expect(pj.voucherSignature).toMatch(/^0x/);
    expect(pj.metadataURI).toContain("/api/agents/ag-atlas/metadata");

    const status = await body(await claimRoute.GET(req("/api/agents/ag-atlas/migration-claim"), P({ id: "ag-atlas" })));
    expect(status.needsMigration).toBe(true);
    expect(status.claim.status).toBe("pending");
    expect(status.claim.legacyTokenId).toBe("4");

    // A non-owner cannot prepare a claim.
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const notOwner = await claimRoute.POST(req("/api/agents/ag-atlas/migration-claim", "POST", {}, ownerCookie), P({ id: "ag-atlas" }));
    expect(notOwner.status).toBe(403);
    await notOwner.text();
  });
});
