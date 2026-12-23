import { beforeEach, describe, expect, test } from "bun:test";
import * as bundlesRoute from "../../src/app/api/marketplace/bundles/route";
import * as bundleIdRoute from "../../src/app/api/marketplace/bundles/[id]/route";
import * as equipmentRoute from "../../src/app/api/equipment/route";
import * as equipmentMarketRoute from "../../src/app/api/marketplace/equipment/route";
import * as equipmentListingRoute from "../../src/app/api/marketplace/equipment/[id]/route";
import * as reputationRoute from "../../src/app/api/reputation/route";
import * as reputationAgentRoute from "../../src/app/api/reputation/[agentId]/route";
import * as otlpTracesRoute from "../../src/app/api/otlp/v1/traces/route";
import * as otlpStatusRoute from "../../src/app/api/otlp/status/route";
import * as db from "../../src/lib/db";
import { resetCollectorForTests } from "../../src/lib/telemetry/collector";
import { OWNER, OTHER, req, P, loginWith, claimFixtureAsOwner } from "../helpers";

const body = async (res: Response) => JSON.parse(await res.text());

beforeEach(() => {
  db.resetDb();
  claimFixtureAsOwner();
  for (const l of db.db.listings) l.status = "cancelled";
  resetCollectorForTests();
});

describe("bundles API", () => {
  test("creates, lists and cancels a bundle; rejects non-owner cancellation", async () => {
    const a1 = db.createAgentDraft({ name: "API Bundle One", creatorId: "cr-local", owner: OWNER });
    db.mintAgent(a1.id, { txHash: "0x" + "1".repeat(64), chainId: 31337, tokenId: "801" });
    const a2 = db.createAgentDraft({ name: "API Bundle Two", creatorId: "cr-local", owner: OWNER });
    db.mintAgent(a2.id, { txHash: "0x" + "2".repeat(64), chainId: 31337, tokenId: "802" });
    db.getAgentById(a1.id)!.owner = OWNER;
    db.getAgentById(a2.id)!.owner = OWNER;
    const ownerCookie = await loginWith((await import("../helpers")).OWNER_ACCOUNT);
    const otherCookie = await loginWith((await import("../helpers")).OTHER_ACCOUNT);

    const created = await bundlesRoute.POST(
      req("/api/marketplace/bundles", "POST", { name: "API Duo", items: [{ agentId: a1.id, priceEth: 1 }, { agentId: a2.id, priceEth: 2 }] }, ownerCookie)
    );
    expect(created.status).toBe(201);
    const j = await body(created);
    expect(j.bundle.priceEth).toBe(3);

    const getRes = await bundlesRoute.GET(req("/api/marketplace/bundles"));
    expect(getRes.status).toBe(200);
    const list = await body(getRes);
    expect(list.bundles.some((b: { id: string }) => b.id === j.bundle.id)).toBe(true);
    expect(list.agentNames[a1.id]).toBe("API Bundle One");

    const forbidden = await bundleIdRoute.POST(req(`/api/marketplace/bundles/${j.bundle.id}`, "POST", { action: "cancel" }, otherCookie), P({ id: j.bundle.id }));
    expect(forbidden.status).toBe(403);
    await forbidden.text();

    const cancelled = await bundleIdRoute.POST(req(`/api/marketplace/bundles/${j.bundle.id}`, "POST", { action: "cancel" }, ownerCookie), P({ id: j.bundle.id }));
    expect(cancelled.status).toBe(200);
    expect((await body(cancelled)).bundle.status).toBe("cancelled");
  });

  test("rejects invalid bundles without a wallet", async () => {
    const res = await bundlesRoute.POST(req("/api/marketplace/bundles", "POST", { name: "No Auth", items: [] }));
    expect(res.status).toBe(401);
    await res.text();
  });
});

describe("equipment marketplace API", () => {
  test("mint -> list -> buy changes vault balances", async () => {
    const ownerCookie = await loginWith((await import("../helpers")).OWNER_ACCOUNT);
    const otherCookie = await loginWith((await import("../helpers")).OTHER_ACCOUNT);
    const mint = await equipmentRoute.POST(
      req("/api/equipment", "POST", { name: "Test Core", slot: "core", supply: 5, compatible: "all", color: "#8f7bff", note: "API test" }, ownerCookie)
    );
    expect(mint.status).toBe(201);
    const minted = await body(mint);
    expect(minted.owned.find((o: { itemId: string }) => o.itemId === minted.item.id)?.quantity).toBe(5);

    const listed = await equipmentMarketRoute.POST(
      req("/api/marketplace/equipment", "POST", { itemId: minted.item.id, priceEth: 0.2, quantity: 2 }, ownerCookie)
    );
    expect(listed.status).toBe(201);
    const listing = (await body(listed)).listing;

    const active = await body(await equipmentMarketRoute.GET(req("/api/marketplace/equipment?status=active")));
    expect(active.listings.some((l: { id: string }) => l.id === listing.id)).toBe(true);

    const buy = await equipmentListingRoute.POST(
      req(`/api/marketplace/equipment/${listing.id}`, "POST", { action: "buy" }, otherCookie),
      P({ id: listing.id })
    );
    expect(buy.status).toBe(200);
    expect((await body(buy)).listing.status).toBe("sold");

    const equipOther = await body(await equipmentRoute.GET(req(`/api/equipment?owner=${OTHER}`, "GET", undefined, otherCookie)));
    expect(equipOther.owned.find((o: { itemId: string }) => o.itemId === minted.item.id)?.quantity).toBe(2);
    const equipOwner = await body(await equipmentRoute.GET(req(`/api/equipment?owner=${OWNER}`, "GET", undefined, ownerCookie)));
    expect(equipOwner.owned.find((o: { itemId: string }) => o.itemId === minted.item.id)?.quantity).toBe(3);
  });

  test("listing more than the vault balance is rejected", async () => {
    const ownerCookie = await loginWith((await import("../helpers")).OWNER_ACCOUNT);
    const res = await equipmentMarketRoute.POST(
      req("/api/marketplace/equipment", "POST", { itemId: "eq-core-iris", priceEth: 1, quantity: 1 }, ownerCookie)
    );
    expect(res.status).toBe(409);
    await res.text();
  });
});

describe("reputation API", () => {
  test("returns leaderboard and per-agent breakdown", async () => {
    const list = await reputationRoute.GET(req("/api/reputation"));
    expect(list.status).toBe(200);
    const j = await body(list);
    expect(j.algorithm.version).toBeTruthy();
    expect(Array.isArray(j.leaderboard)).toBe(true);
    const single = await reputationAgentRoute.GET(req("/api/reputation/ag-atlas"), P({ agentId: "ag-atlas" }));
    expect(single.status).toBe(200);
    const sj = await body(single);
    expect(sj.reputation.agentId).toBe("ag-atlas");
    expect(sj.reputation.components).toHaveLength(5);
    const missing = await reputationAgentRoute.GET(req("/api/reputation/nope"), P({ agentId: "nope" }));
    expect(missing.status).toBe(404);
    await missing.text();
  });
});

describe("OTLP collector API", () => {
  test("accepts OTLP JSON traces and exposes status", async () => {
    const payload = {
      resourceSpans: [
        {
          resource: { attributes: [{ key: "service.name", value: { stringValue: "sovereign-agents" } }] },
          scopeSpans: [{ spans: [{ traceId: "t", spanId: "s", name: "span", startTimeUnixNano: "1000000", endTimeUnixNano: "3000000", status: { code: 0 } }] }],
        },
      ],
    };
    const res = await otlpTracesRoute.POST(
      new Request("http://localhost:3000/api/otlp/v1/traces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) })
    );
    expect(res.status).toBe(200);
    expect((await body(res)).accepted).toBe(1);
    const status = await otlpStatusRoute.GET();
    const sj = await body(status);
    expect(sj.collector.totalSpans).toBe(1);
    expect(sj.collector.services).toContain("sovereign-agents");
  });

  test("rejects protobuf and invalid payloads", async () => {
    const proto = await otlpTracesRoute.POST(
      new Request("http://localhost:3000/api/otlp/v1/traces", { method: "POST", headers: { "content-type": "application/x-protobuf" }, body: "abc" })
    );
    expect(proto.status).toBe(415);
    await proto.text();
    const bad = await otlpTracesRoute.POST(
      new Request("http://localhost:3000/api/otlp/v1/traces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ resourceSpans: "no" }) })
    );
    expect(bad.status).toBe(400);
    await bad.text();
  });
});
