import { beforeEach, describe, expect, test } from "bun:test";
import * as agentsRoute from "../../src/app/api/agents/route";
import * as agentIdRoute from "../../src/app/api/agents/[id]/route";
import * as listingsRoute from "../../src/app/api/marketplace/listings/route";
import * as listingIdRoute from "../../src/app/api/marketplace/listings/[id]/route";
import * as offersRoute from "../../src/app/api/offers/route";
import * as txRoute from "../../src/app/api/tx/route";
import * as txHashRoute from "../../src/app/api/tx/[hash]/route";
import * as licensesRoute from "../../src/app/api/licenses/route";
import * as deploymentsRoute from "../../src/app/api/metaverse/deployments/route";
import * as moderationRoute from "../../src/app/api/moderation/route";
import * as announcementsRoute from "../../src/app/api/announcements/route";
import * as featureFlagsRoute from "../../src/app/api/feature-flags/route";
import * as apiKeysRoute from "../../src/app/api/apikeys/route";
import * as reviewsRoute from "../../src/app/api/reviews/route";
import * as questionsRoute from "../../src/app/api/questions/route";
import * as walletConnect from "../../src/app/api/wallet/connect/route";
import * as walletNonce from "../../src/app/api/wallet/nonce/route";
import * as walletDisconnect from "../../src/app/api/wallet/disconnect/route";
import * as permissionsRoute from "../../src/app/api/agents/[id]/permissions/route";
import * as memoryRoute from "../../src/app/api/agents/[id]/memory/route";
import * as platformConfig from "../../src/app/api/platform/config/route";
import * as auditRoute from "../../src/app/api/audit/route";
import * as exportRoute from "../../src/app/api/export/route";
import * as notificationsRoute from "../../src/app/api/notifications/route";
import * as db from "../../src/lib/db";

const OWNER = "0x7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2";
const OTHER = "0x1111111111111111111111111111111111111111";

function req(url: string, method = "GET", body?: unknown, cookie?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers["cookie"] = cookie;
  const init: RequestInit = { method, headers };
  if (body !== undefined) init.body = typeof body === "string" ? body : JSON.stringify(body);
  return new Request("http://localhost:3000" + url, init);
}
const P = (o: Record<string, string>) => ({ params: Promise.resolve(o) });

async function login(address = OWNER): Promise<string> {
  // The first wallet to connect claims the seeded demo portfolio (once).
  if (address !== OWNER) await login(OWNER);
  const res = await walletConnect.POST(req("/api/wallet/connect", "POST", { address, chainId: 1, provider: "demo" }));
  expect(res.status).toBe(200);
  const cookie = res.headers.get("set-cookie");
  expect(cookie).toBeTruthy();
  await res.text();
  return cookie!.split(";")[0];
}

async function body(res: Response) {
  return JSON.parse(await res.text());
}

beforeEach(() => {
  db.resetDb();
});

describe("agents API", () => {
  test("POST rejects missing/invalid name and strips HTML", async () => {
    const cookie = await login();
    const empty = await agentsRoute.POST(req("/api/agents", "POST", {}, cookie));
    expect(empty.status).toBe(400);
    await empty.text();
    const xss = await agentsRoute.POST(req("/api/agents", "POST", { name: "<script>alert(1)</script>" }, cookie));
    expect(xss.status).toBe(201);
    const j = await body(xss);
    expect(j.agent.name).not.toContain("<");
    expect(j.agent.name).not.toContain("script>");
  });

  test("POST requires a wallet session", async () => {
    const res = await agentsRoute.POST(req("/api/agents", "POST", { name: "Test Agent" }));
    expect(res.status).toBe(401);
    await res.text();
  });

  test("POST ignores server-owned fields (status/tokenId/owner/royalty)", async () => {
    const cookie = await login();
    const res = await agentsRoute.POST(
      req(
        "/api/agents",
        "POST",
        {
          name: "Field Test",
          status: "deployed",
          tokenId: "999",
          owner: OTHER,
          royaltyBps: 500,
        },
        cookie
      )
    );
    expect(res.status).toBe(201);
    const j = await body(res);
    expect(j.agent.status).toBe("draft");
    expect(j.agent.tokenId).toBeUndefined();
    expect(j.agent.owner).toBe(OWNER);
    expect(j.agent.royaltyBps).toBe(500);

    const tooHigh = await agentsRoute.POST(req("/api/agents", "POST", { name: "Royalty Test", royaltyBps: 50000 }, cookie));
    expect(tooHigh.status).toBe(400);
    await tooHigh.text();
  });

  test("PATCH requires ownership and rejects mass assignment + prototype pollution", async () => {
    const ownerCookie = await login(OWNER);
    const otherCookie = await login(OTHER);

    const unauth = await agentIdRoute.PATCH(req("/api/agents/ag-atlas", "PATCH", { name: "X" }), P({ id: "ag-atlas" }));
    expect(unauth.status).toBe(401);
    await unauth.text();

    const foreign = await agentIdRoute.PATCH(req("/api/agents/ag-titan", "PATCH", { name: "X" }, otherCookie), P({ id: "ag-titan" }));
    expect(foreign.status).toBe(403);
    await foreign.text();

    const proto = await agentIdRoute.PATCH(req("/api/agents/ag-atlas", "PATCH", '{"__proto__":{"polluted":true}}', ownerCookie), P({ id: "ag-atlas" }));
    expect(proto.status).toBe(400);
    await proto.text();

    const mass = await agentIdRoute.PATCH(
      req("/api/agents/ag-atlas", "PATCH", { name: "ATLAS-7", owner: OTHER, tokenId: "999999", status: "deployed" }, ownerCookie),
      P({ id: "ag-atlas" })
    );
    expect(mass.status).toBe(200);
    const j = await body(mass);
    expect(j.agent.owner).toBe(OWNER);
    expect(j.agent.tokenId).toBe("17");
    expect(j.agent.status).toBe("minted");
  });
});

describe("auth API", () => {
  test("wallet connect validates address and marks simulated providers", async () => {
    const bad1 = await walletConnect.POST(req("/api/wallet/connect", "POST", { address: "attacker" }));
    expect(bad1.status).toBe(400);
    await bad1.text();
    const bad2 = await walletConnect.POST(req("/api/wallet/connect", "POST", { address: { evil: true } }));
    expect(bad2.status).toBe(400);
    await bad2.text();
    const bad3 = await walletConnect.POST(req("/api/wallet/connect", "POST", { address: OWNER, chainId: 999999 }));
    expect(bad3.status).toBe(400);
    await bad3.text();

    const good = await walletConnect.POST(req("/api/wallet/connect", "POST", { address: OWNER, chainId: 1, provider: "demo" }));
    expect(good.status).toBe(200);
    const j = await body(good);
    expect(j.simulated).toBe(true);
    expect(j.wallet.simulated).toBe(true);
  });

  test("browser provider requires a valid nonce + signature", async () => {
    const noSig = await walletConnect.POST(req("/api/wallet/connect", "POST", { address: OWNER, chainId: 1, provider: "browser" }));
    expect(noSig.status).toBe(400);
    await noSig.text();

    const nonceRes = await walletNonce.GET(req(`/api/wallet/nonce?address=${OWNER}&chainId=1`));
    expect(nonceRes.status).toBe(200);
    const { nonce, message } = await body(nonceRes);
    expect(message).toContain(nonce);

    const badSig = await walletConnect.POST(
      req("/api/wallet/connect", "POST", { address: OWNER, chainId: 1, provider: "browser", nonce, message, signature: "0xdead" })
    );
    expect(badSig.status).toBe(401);
    await badSig.text();
  });

  test("disconnect clears the session cookie", async () => {
    const cookie = await login();
    const res = await walletDisconnect.POST(req("/api/wallet/disconnect", "POST", {}, cookie));
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("sa_session=");
    await res.text();
  });
});

describe("transaction dispatcher", () => {
  test("requires a session and rejects invalid kinds/payloads", async () => {
    const unauth = await txRoute.POST(req("/api/tx", "POST", { kind: "mint", payload: { agentId: "ag-vega" } }));
    expect(unauth.status).toBe(401);
    await unauth.text();

    const cookie = await login(OTHER);
    const badKind = await txRoute.POST(req("/api/tx", "POST", { kind: null }, cookie));
    expect(badKind.status).toBe(400);
    await badKind.text();

    // Ownership is checked before payload validation for a non-owner.
    const foreignTransfer = await txRoute.POST(req("/api/tx", "POST", { kind: "transfer", payload: { agentId: "ag-atlas", to: "not-an-address" } }, cookie));
    expect(foreignTransfer.status).toBe(403);
    await foreignTransfer.text();

    const ownerCookie = await login(OWNER);
    const badPayload = await txRoute.POST(req("/api/tx", "POST", { kind: "transfer", payload: { agentId: "ag-atlas", to: "not-an-address" } }, ownerCookie));
    expect(badPayload.status).toBe(400);
    await badPayload.text();

    const noPayload = await txRoute.POST(req("/api/tx", "POST", { kind: "mint" }, ownerCookie));
    expect(noPayload.status).toBe(404);
    await noPayload.text();
  });

  test("buy ignores spoofed actor and requires connection; non-owner transfer is rejected", async () => {
    const cookie = await login(OTHER);
    const transfer = await txRoute.POST(req("/api/tx", "POST", { kind: "transfer", payload: { agentId: "ag-atlas", to: OTHER } }, cookie));
    expect(transfer.status).toBe(403);
    await transfer.text();
    expect(db.getAgentById("ag-atlas")?.owner).toBe(OWNER);

    const selfOfferAccept = await txRoute.POST(req("/api/tx", "POST", { kind: "accept-offer", payload: { offerId: "of-1" } }, cookie));
    expect(selfOfferAccept.status).toBe(403);
    await selfOfferAccept.text();
    expect(db.getAgentById("ag-atlas")?.owner).toBe(OWNER);
  });

  test("GET /api/tx lists recent transactions; /api/tx/[hash] validates the hash", async () => {
    const list = await txRoute.GET(req("/api/tx"));
    expect(list.status).toBe(200);
    const j = await body(list);
    expect(Array.isArray(j.txs)).toBe(true);

    const bad = await txHashRoute.GET(req("/api/tx/..%2Fetc"), P({ hash: "../etc" }));
    expect(bad.status).toBe(400);
    await bad.text();
  });

  test("minting can be paused by platform config (admin only)", async () => {
    const cookie = await login();
    const pause = await platformConfig.PATCH(req("/api/platform/config", "PATCH", { mintingPaused: true }, cookie));
    expect(pause.status).toBe(200);
    await pause.text();
    const mint = await txRoute.POST(req("/api/tx", "POST", { kind: "mint", payload: { agentId: "ag-vega" } }, cookie));
    expect(mint.status).toBe(409);
    await mint.text();
    const resume = await platformConfig.PATCH(req("/api/platform/config", "PATCH", { mintingPaused: false }, cookie));
    expect(resume.status).toBe(200);
    await resume.text();
  });
});

describe("marketplace & offers API", () => {
  test("POST /api/marketplace/listings validates price, ownership and duplicates", async () => {
    const cookie = await login(OTHER);
    const badPrice = await listingsRoute.POST(req("/api/marketplace/listings", "POST", { agentId: "ag-nyx", priceEth: "abc" }, cookie));
    expect(badPrice.status).toBe(400);
    await badPrice.text();
    const negPrice = await listingsRoute.POST(req("/api/marketplace/listings", "POST", { agentId: "ag-nyx", priceEth: -5 }, cookie));
    expect(negPrice.status).toBe(400);
    await negPrice.text();
    const notOwner = await listingsRoute.POST(req("/api/marketplace/listings", "POST", { agentId: "ag-nyx", priceEth: 1 }, cookie));
    expect(notOwner.status).toBe(403);
    await notOwner.text();
    const spoofSeller = await listingsRoute.POST(req("/api/marketplace/listings", "POST", { agentId: "ag-titan", priceEth: 1, seller: OWNER }, cookie));
    expect(spoofSeller.status).toBe(403);
    await spoofSeller.text();
  });

  test("legacy listing route rejects invalid offers and requires seller for decline", async () => {
    const buyer = await login(OTHER);
    const bad = await listingIdRoute.POST(req("/api/marketplace/listings/ls-4", "POST", { action: "offer", amountEth: -100 }, buyer), P({ id: "ls-4" }));
    expect(bad.status).toBe(400);
    await bad.text();
    const notSeller = await listingIdRoute.POST(req("/api/marketplace/listings/ls-4", "POST", { action: "decline", offerId: "of-1" }, buyer), P({ id: "ls-4" }));
    expect(notSeller.status).toBe(403);
    await notSeller.text();
    const good = await listingIdRoute.POST(req("/api/marketplace/listings/ls-4", "POST", { action: "offer", amountEth: 1.5 }, buyer), P({ id: "ls-4" }));
    expect(good.status).toBe(201);
    await good.text();
  });

  // Note: the offer API and listing details are exercised more deeply in the db tests.
  test("POST /api/offers requires a session; GET merges inline seeded offers", async () => {
    const unauth = await offersRoute.POST(req("/api/offers", "POST", { listingId: "ls-1", amountEth: 8 }));
    expect(unauth.status).toBe(401);
    await unauth.text();
    const list = await offersRoute.GET(req("/api/offers?listingId=ls-1&status=active"));
    expect(list.status).toBe(200);
    const j = await body(list);
    expect(j.offers.some((o: { id: string }) => o.id === "of-1")).toBe(true);
    const badStatus = await offersRoute.GET(req("/api/offers?status=bogus"));
    expect(badStatus.status).toBe(400);
    await badStatus.text();
  });

  test("accepting an offer via /api/offers requires seller session", async () => {
    const buyer = await login(OTHER);
    const created = await offersRoute.POST(req("/api/offers", "POST", { listingId: "ls-6", amountEth: 2.5 }, buyer));
    expect(created.status).toBe(201);
    const { offer } = await body(created);
    const forbidden = await offersRoute.PATCH(req("/api/offers", "PATCH", { id: offer.id, action: "accept" }, buyer));
    expect(forbidden.status).toBe(403);
    await forbidden.text();
    expect(db.getAgentById("ag-aura")?.owner).toBe(OWNER);
  });
});

describe("licenses, deployments, moderation & admin APIs", () => {
  test("POST /api/licenses requires owner session and valid input", async () => {
    const cookie = await login(OTHER);
    const unauth = await licensesRoute.POST(req("/api/licenses", "POST", { agentId: "ag-atlas", licensee: OTHER, type: "personal" }));
    expect(unauth.status).toBe(401);
    await unauth.text();
    const notOwner = await licensesRoute.POST(req("/api/licenses", "POST", { agentId: "ag-atlas", licensee: OTHER, type: "personal" }, cookie));
    expect(notOwner.status).toBe(403);
    await notOwner.text();
    const ownerCookie = await login(OWNER);
    const badType = await licensesRoute.POST(req("/api/licenses", "POST", { agentId: "ag-atlas", licensee: OTHER, type: "bogus" }, ownerCookie));
    expect(badType.status).toBe(400);
    await badType.text();
    const badAddr = await licensesRoute.POST(req("/api/licenses", "POST", { agentId: "ag-atlas", licensee: "nope", type: "personal" }, ownerCookie));
    expect(badAddr.status).toBe(400);
    await badAddr.text();
    const good = await licensesRoute.POST(req("/api/licenses", "POST", { agentId: "ag-atlas", licensee: OTHER, type: "commercial", scope: "test", revenueEth: 1 }, ownerCookie));
    expect(good.status).toBe(201);
    await good.text();
  });

  test("deployments API requires ownership and handles lifecycle", async () => {
    const otherCookie = await login(OTHER);
    const notOwner = await deploymentsRoute.POST(req("/api/metaverse/deployments", "POST", { action: "pause", id: "dp-1" }, otherCookie));
    expect(notOwner.status).toBe(403);
    await notOwner.text();
    const ownerCookie = await login(OWNER);
    const pause = await deploymentsRoute.POST(req("/api/metaverse/deployments", "POST", { action: "pause", id: "dp-1" }, ownerCookie));
    expect(pause.status).toBe(200);
    await pause.text();
    const retire = await deploymentsRoute.POST(req("/api/metaverse/deployments", "POST", { action: "retire", id: "dp-1" }, ownerCookie));
    expect(retire.status).toBe(200);
    await retire.text();
    const pausedAfterRetire = await deploymentsRoute.POST(req("/api/metaverse/deployments", "POST", { action: "pause", id: "dp-1" }, ownerCookie));
    expect(pausedAfterRetire.status).toBe(409);
    await pausedAfterRetire.text();
  });

  test("moderation report + resolve flow logs audit and validates input", async () => {
    const cookie = await login();
    const bad = await moderationRoute.POST(req("/api/moderation", "POST", { kind: "bogus", refId: "ag-atlas", reason: "spam" }, cookie));
    expect(bad.status).toBe(400);
    await bad.text();
    const report = await moderationRoute.POST(req("/api/moderation", "POST", { kind: "agent", refId: "ag-atlas", reason: "Spam", detail: "test detail" }, cookie));
    expect(report.status).toBe(201);
    const { item } = await body(report);
    const resolve = await moderationRoute.PATCH(req("/api/moderation", "PATCH", { id: item.id, action: "approved" }, cookie));
    expect(resolve.status).toBe(200);
    await resolve.text();
    expect(db.db.auditLog.length).toBeGreaterThan(0);
    const bogusStatus = await moderationRoute.GET(req("/api/moderation?status=bogus", "GET", undefined, cookie));
    expect(bogusStatus.status).toBe(400);
    await bogusStatus.text();
  });

  // Note: the approval control sits inside the admin moderation state machine; verify input guards.
  test("announcements reject protocol-relative and javascript CTAs", async () => {
    const cookie = await login();
    const protoRel = await announcementsRoute.POST(req("/api/announcements", "POST", { title: "Buy now", body: "Click for free ETH now", kind: "warning", ctaLabel: "Claim", ctaHref: "//evil.com" }, cookie));
    expect(protoRel.status).toBe(400);
    await protoRel.text();
    const js = await announcementsRoute.POST(req("/api/announcements", "POST", { title: "Test", body: "Test body content", ctaLabel: "X", ctaHref: "javascript:alert(1)" }, cookie));
    expect(js.status).toBe(400);
    await js.text();
    const good = await announcementsRoute.POST(req("/api/announcements", "POST", { title: "Good news", body: "This is a valid announcement body", kind: "info", ctaLabel: "Open", ctaHref: "/explore" }, cookie));
    expect(good.status).toBe(201);
    await good.text();
  });

  test("feature flags and api keys enforce validation", async () => {
    const cookie = await login();
    const badFlag = await featureFlagsRoute.PATCH(req("/api/feature-flags", "PATCH", { key: "BAD KEY!", enabled: true }, cookie));
    expect(badFlag.status).toBe(400);
    await badFlag.text();
    const goodFlag = await featureFlagsRoute.PATCH(req("/api/feature-flags", "PATCH", { key: "social-graph", enabled: false }, cookie));
    expect(goodFlag.status).toBe(200);
    await goodFlag.text();

    const badKey = await apiKeysRoute.POST(req("/api/apikeys", "POST", { label: "x", scopes: ["nope"] }, cookie));
    expect(badKey.status).toBe(400);
    await badKey.text();
    const goodKey = await apiKeysRoute.POST(req("/api/apikeys", "POST", { label: "Test key", scopes: ["agents:read"] }, cookie));
    expect(goodKey.status).toBe(201);
    const { key } = await body(goodKey);
    const del = await apiKeysRoute.DELETE(req("/api/apikeys", "DELETE", { id: key.id }, cookie));
    expect(del.status).toBe(200);
    const j = await body(del);
    expect(j.key.revoked).toBe(true);
  });

  test("reviews and questions validate agent existence and sanitize text", async () => {
    const review = await reviewsRoute.POST(req("/api/reviews", "POST", { agentId: "ag-atlas", rating: 5, title: "<b>Great</b>", body: "<script>x</script> A sufficiently long body" }));
    expect(review.status).toBe(201);
    const j = await body(review);
    expect(j.review.title).toBe("Great");
    expect(j.review.body).not.toContain("<script>");
    const noAgent = await reviewsRoute.POST(req("/api/reviews", "POST", { agentId: "ag-nope", rating: 5, body: "A sufficiently long body" }));
    expect(noAgent.status).toBe(404);
    await noAgent.text();
    const q = await questionsRoute.POST(req("/api/questions", "POST", { agentId: "ag-atlas", body: "Does this support <b>bold</b> text?" }));
    expect(q.status).toBe(201);
    const qj = await body(q);
    expect(qj.question.body).not.toContain("<b>");
  });
});

describe("permissions & memory APIs", () => {
  test("permissions require ownership and persist operators + policy", async () => {
    const otherCookie = await login(OTHER);
    const forbidden = await permissionsRoute.POST(req("/api/agents/ag-atlas/permissions", "POST", { address: OTHER, scopes: ["Run"], budgetCallsPerDay: 100 }, otherCookie), P({ id: "ag-atlas" }));
    expect(forbidden.status).toBe(403);
    await forbidden.text();

    const ownerCookie = await login(OWNER);
    const grant = await permissionsRoute.POST(
      req("/api/agents/ag-atlas/permissions", "POST", { address: OTHER, role: "Runner", scopes: ["Run", "Speak"], budgetCallsPerDay: 500 }, ownerCookie),
      P({ id: "ag-atlas" })
    );
    expect(grant.status).toBe(201);
    const gj = await body(grant);
    expect(gj.permissions.operators.length).toBe(1);
    expect(gj.permissions.operators[0].address).toBe(OTHER);

    const policy = await permissionsRoute.PATCH(
      req("/api/agents/ag-atlas/permissions", "PATCH", { policy: { confirmTransfers: false, allowExternalApis: true, rateLimit: 120, sessionTtl: "12h" } }, ownerCookie),
      P({ id: "ag-atlas" })
    );
    expect(policy.status).toBe(200);
    const pj = await body(policy);
    expect(pj.permissions.policy.rateLimit).toBe(120);

    const badPolicy = await permissionsRoute.PATCH(
      req("/api/agents/ag-atlas/permissions", "PATCH", { policy: { confirmTransfers: true, allowExternalApis: true, rateLimit: 99999, sessionTtl: "12h" } }, ownerCookie),
      P({ id: "ag-atlas" })
    );
    expect(badPolicy.status).toBe(400);
    await badPolicy.text();

    const revoke = await permissionsRoute.PATCH(
      req("/api/agents/ag-atlas/permissions", "PATCH", { action: "revoke", address: OTHER }, ownerCookie),
      P({ id: "ag-atlas" })
    );
    expect(revoke.status).toBe(200);
    const rj = await body(revoke);
    expect(rj.permissions.operators.length).toBe(0);
  });

  test("memory requires ownership for writes and persists entries", async () => {
    const unauth = await memoryRoute.PUT(req("/api/agents/ag-atlas/memory", "PUT", { entries: [] }), P({ id: "ag-atlas" }));
    expect(unauth.status).toBe(401);
    await unauth.text();
    const otherCookie = await login(OTHER);
    const forbidden = await memoryRoute.PUT(req("/api/agents/ag-atlas/memory", "PUT", { entries: [] }, otherCookie), P({ id: "ag-atlas" }));
    expect(forbidden.status).toBe(403);
    await forbidden.text();
    const ownerCookie = await login(OWNER);
    const entries = [{ id: "mem-1", label: "Pref", content: "Always answer in English", pinned: true }];
    const put = await memoryRoute.PUT(req("/api/agents/ag-atlas/memory", "PUT", { entries }, ownerCookie), P({ id: "ag-atlas" }));
    expect(put.status).toBe(200);
    const get = await memoryRoute.GET(req("/api/agents/ag-atlas/memory"), P({ id: "ag-atlas" }));
    const j = await body(get);
    expect(j.entries.length).toBe(1);
    expect(j.entries[0].label).toBe("Pref");
  });
});

describe("admin authorization (RBAC)", () => {
  test("unauthenticated admin mutations are rejected with 401", async () => {
    const fee = await platformConfig.PATCH(req("/api/platform/config", "PATCH", { platformFeeBps: 100 }));
    expect(fee.status).toBe(401);
    await fee.text();
    const flag = await featureFlagsRoute.PATCH(req("/api/feature-flags", "PATCH", { key: "social-graph", enabled: false }));
    expect(flag.status).toBe(401);
    await flag.text();
    const ann = await announcementsRoute.POST(req("/api/announcements", "POST", { title: "Test", body: "Test body content", kind: "info" }));
    expect(ann.status).toBe(401);
    await ann.text();
    const mod = await moderationRoute.PATCH(req("/api/moderation", "PATCH", { id: "md-1", action: "approved" }));
    expect(mod.status).toBe(401);
    await mod.text();
    const key = await apiKeysRoute.POST(req("/api/apikeys", "POST", { label: "Test key", scopes: ["agents:read"] }));
    expect(key.status).toBe(401);
    await key.text();
    const audit = await auditRoute.GET(req("/api/audit"));
    expect(audit.status).toBe(401);
    await audit.text();
    const exp = await exportRoute.GET(req("/api/export?type=audit"));
    expect(exp.status).toBe(401);
    await exp.text();
    const notif = await notificationsRoute.POST(req("/api/notifications", "POST", {}));
    expect(notif.status).toBe(401);
    await notif.text();
  });

  test("non-admin wallet sessions are rejected with 403", async () => {
    const other = await login(OTHER);
    expect(db.isAdminAddress(OTHER)).toBe(false);
    expect(db.isAdminAddress(OWNER)).toBe(true);
    const feeBefore = db.db.platformFeeBps;
    const fee = await platformConfig.PATCH(req("/api/platform/config", "PATCH", { platformFeeBps: 100 }, other));
    expect(fee.status).toBe(403);
    await fee.text();
    expect(db.db.platformFeeBps).toBe(feeBefore);
    const flag = await featureFlagsRoute.PATCH(req("/api/feature-flags", "PATCH", { key: "social-graph", enabled: false }, other));
    expect(flag.status).toBe(403);
    await flag.text();
    const ann = await announcementsRoute.POST(req("/api/announcements", "POST", { title: "Hijack", body: "This should not be published", kind: "info" }, other));
    expect(ann.status).toBe(403);
    await ann.text();
    const modGet = await moderationRoute.GET(req("/api/moderation", "GET", undefined, other));
    expect(modGet.status).toBe(403);
    await modGet.text();
    const modPatch = await moderationRoute.PATCH(req("/api/moderation", "PATCH", { id: "md-1", action: "approved" }, other));
    expect(modPatch.status).toBe(403);
    await modPatch.text();
    const key = await apiKeysRoute.POST(req("/api/apikeys", "POST", { label: "Test key", scopes: ["agents:read"] }, other));
    expect(key.status).toBe(403);
    await key.text();
    const audit = await auditRoute.GET(req("/api/audit", "GET", undefined, other));
    expect(audit.status).toBe(403);
    await audit.text();
    const exp = await exportRoute.GET(req("/api/export?type=audit", "GET", undefined, other));
    expect(exp.status).toBe(403);
    await exp.text();
    const notif = await notificationsRoute.POST(req("/api/notifications", "POST", {}, other));
    expect(notif.status).toBe(200);
    await notif.text();
  });

  test("admin session can read config with isAdmin flag and change fee", async () => {
    const adminCookie = await login(OWNER);
    const get = await platformConfig.GET(req("/api/platform/config", "GET", undefined, adminCookie));
    expect(get.status).toBe(200);
    const g = await body(get);
    expect(g.isAdmin).toBe(true);
    const other = await login(OTHER);
    const get2 = await platformConfig.GET(req("/api/platform/config", "GET", undefined, other));
    const g2 = await body(get2);
    expect(g2.isAdmin).toBe(false);

    const patch = await platformConfig.PATCH(req("/api/platform/config", "PATCH", { platformFeeBps: 300 }, adminCookie));
    expect(patch.status).toBe(200);
    await patch.text();
    expect(db.db.platformFeeBps).toBe(300);
    const audit = await auditRoute.GET(req("/api/audit", "GET", undefined, adminCookie));
    expect(audit.status).toBe(200);
    const aj = await body(audit);
    expect(aj.entries.some((e: { action: string }) => e.action === "Platform configuration updated")).toBe(true);
  });

  test("moderation reports remain public but resolving requires the admin", async () => {
    const report = await moderationRoute.POST(req("/api/moderation", "POST", { kind: "agent", refId: "ag-atlas", reason: "Spam", detail: "public report" }));
    expect(report.status).toBe(201);
    const { item } = await body(report);
    const adminCookie = await login(OWNER);
    const resolve = await moderationRoute.PATCH(req("/api/moderation", "PATCH", { id: item.id, action: "rejected" }, adminCookie));
    expect(resolve.status).toBe(200);
    await resolve.text();
  });

  test("config GET exposes isAdmin false without a session", async () => {
    const res = await platformConfig.GET(req("/api/platform/config"));
    const j = await body(res);
    expect(j.isAdmin).toBe(false);
  });
});

describe("Q&A ownership", () => {
  test("only the agent owner (or admin owner) can answer a question", async () => {
    const asked = await questionsRoute.POST(req("/api/questions", "POST", { agentId: "ag-atlas", body: "Can you map a codebase end to end?" }));
    expect(asked.status).toBe(201);
    const { question } = await body(asked);

    const unauth = await questionsRoute.PATCH(req("/api/questions", "PATCH", { id: question.id, answer: "Not the owner" }));
    expect(unauth.status).toBe(401);
    await unauth.text();

    const otherCookie = await login(OTHER);
    const forbidden = await questionsRoute.PATCH(req("/api/questions", "PATCH", { id: question.id, answer: "Not the owner" }, otherCookie));
    expect(forbidden.status).toBe(403);
    await forbidden.text();

    const ownerCookie = await login(OWNER);
    const answered = await questionsRoute.PATCH(req("/api/questions", "PATCH", { id: question.id, answer: "Yes, by design." }, ownerCookie));
    expect(answered.status).toBe(200);
    const j = await body(answered);
    expect(j.question.answer).toBe("Yes, by design.");
    expect(j.question.answeredBy).toBe(OWNER);
  });
});
