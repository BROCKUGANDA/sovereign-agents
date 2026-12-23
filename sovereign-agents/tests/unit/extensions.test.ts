import { beforeEach, describe, expect, test } from "bun:test";
import * as db from "../../src/lib/db";
import { agentReputation, reputationLeaderboard, REPUTATION_WEIGHTS } from "../../src/lib/reputation";
import { collectorSnapshot, parseOtlpTraces, recordOtlpTraces, resetCollectorForTests } from "../../src/lib/telemetry/collector";
import { decentralandAdapter } from "../../src/lib/metaverse/adapters";
import { OWNER, OTHER, claimFixtureAsOwner } from "../helpers";

function mintedAgent(name: string, tokenId: string): string {
  const a = db.createAgentDraft({ name, creatorId: "cr-local", owner: OWNER });
  db.mintAgent(a.id, { txHash: `0x${"1".repeat(64)}`, chainId: 31337, tokenId });
  return a.id;
}

beforeEach(() => {
  db.resetDb();
  claimFixtureAsOwner();
  for (const l of db.db.listings) l.status = "cancelled";
  resetCollectorForTests();
});

describe("bundles", () => {
  test("createBundle sums prices, blocks individual listing, and purchase transfers ownership", () => {
    const a1 = mintedAgent("Bundle One", "901");
    const a2 = mintedAgent("Bundle Two", "902");
    const bundle = db.createBundle({
      seller: OWNER,
      name: "Test Duo",
      description: "two agents",
      items: [
        { agentId: a1, priceEth: 1.1 },
        { agentId: a2, priceEth: 2.2 },
      ],
    })!;
    expect(bundle).toBeTruthy();
    expect(bundle.priceEth).toBe(3.3);
    expect(bundle.status).toBe("active");
    expect(db.bundleContainsActiveAgent(a1)).toBe(true);

    // An agent in an active bundle cannot be listed individually.
    expect(db.createListing({ agentId: a1, seller: OWNER, type: "fixed", priceEth: 1 })).toBeUndefined();

    // Duplicate items and non-owned agents are rejected.
    expect(
      db.createBundle({ seller: OWNER, name: "Dup", items: [{ agentId: a1, priceEth: 1 }, { agentId: a1, priceEth: 1 }] })
    ).toBeUndefined();
    expect(
      db.createBundle({ seller: OTHER, name: "Not Mine", items: [{ agentId: a1, priceEth: 1 }, { agentId: a2, priceEth: 1 }] })
    ).toBeUndefined();

    const result = db.purchaseBundle(bundle.id, OTHER, { txHashes: ["0x" + "a".repeat(64), "0x" + "b".repeat(64)] })!;
    expect(result).toBeTruthy();
    expect(result.bundle.status).toBe("sold");
    expect(result.bundle.buyer).toBe(OTHER);
    expect(result.agents).toHaveLength(2);
    expect(db.getAgentById(a1)!.owner).toBe(OTHER);
    expect(db.getAgentById(a2)!.owner).toBe(OTHER);
    expect(db.getAgentById(a1)!.provenance.some((p) => p.type === "sold")).toBe(true);
  });

  test("cancelBundle only works for the seller and releases the bundle slot", () => {
    const a1 = mintedAgent("Cancel One", "903");
    const a2 = mintedAgent("Cancel Two", "904");
    const bundle = db.createBundle({
      seller: OWNER,
      name: "Cancel Duo",
      items: [{ agentId: a1, priceEth: 1 }, { agentId: a2, priceEth: 1 }],
    })!;
    expect(db.cancelBundle(bundle.id, OTHER)).toBeUndefined();
    expect(db.cancelBundle(bundle.id, OWNER)!.status).toBe("cancelled");
    expect(db.bundleContainsActiveAgent(a1)).toBe(false);
    expect(db.createListing({ agentId: a1, seller: OWNER, type: "fixed", priceEth: 2 })).toBeTruthy();
  });
});

describe("equipment marketplace ledger", () => {
  test("credit, list, cancel and buy move escrowed quantities correctly", () => {
    const item = { id: "eq-test-1" };
    db.creditEquipment(item.id, OWNER, 5);
    expect(db.getEquipmentBalance(item.id, OWNER)).toBe(5);
    const listing = db.createEquipmentListing({ itemId: item.id, seller: OWNER, priceEth: 0.25, quantity: 2 })!;
    expect(listing).toBeTruthy();
    expect(db.getEquipmentBalance(item.id, OWNER)).toBe(3);
    const second = db.createEquipmentListing({ itemId: item.id, seller: OWNER, priceEth: 0.3, quantity: 1 })!;
    expect(db.cancelEquipmentListing(second.id, OTHER)).toBeUndefined();
    expect(db.cancelEquipmentListing(second.id, OWNER)!.status).toBe("cancelled");
    expect(db.getEquipmentBalance(item.id, OWNER)).toBe(3);

    expect(db.purchaseEquipmentListing(listing.id, OWNER)).toBeUndefined();
    const sold = db.purchaseEquipmentListing(listing.id, OTHER)!;
    expect(sold.status).toBe("sold");
    expect(db.getEquipmentBalance(item.id, OTHER)).toBe(2);

    // Cannot list more than the remaining balance.
    expect(db.createEquipmentListing({ itemId: item.id, seller: OWNER, priceEth: 1, quantity: 99 })).toBeUndefined();
  });
});

describe("algorithmic reputation", () => {
  test("is deterministic, bounded and explainable", () => {
    const agent = db.getAgent("ag-atlas")!;
    const r1 = agentReputation(agent);
    const r2 = agentReputation(agent);
    expect(r1.score).toBe(r2.score);
    expect(r1.score).toBeGreaterThanOrEqual(0);
    expect(r1.score).toBeLessThanOrEqual(1000);
    expect(r1.components).toHaveLength(5);
    expect(r1.components.reduce((s, c) => s + c.weight, 0)).toBeCloseTo(1, 5);
    expect(Object.values(REPUTATION_WEIGHTS).reduce((s, w) => s + w, 0)).toBeCloseTo(1, 5);
    expect(r1.grade).toBeTruthy();
    expect(r1.disclaimer).toContain("not a universal");
  });

  test("verified signals raise the score and leaderboard is sorted", () => {
    const agent = db.getAgent("ag-atlas")!;
    const before = agentReputation(agent).score;
    db.addReview({ agentId: agent.id, author: OTHER, rating: 5, title: "Great", body: "Works well" });
    db.addReview({ agentId: agent.id, author: OWNER, rating: 5, title: "Great", body: "Works well" });
    const after = agentReputation(agent).score;
    expect(after).toBeGreaterThan(before);
    const board = reputationLeaderboard(10);
    for (let i = 1; i < board.length; i += 1) expect(board[i - 1].score).toBeGreaterThanOrEqual(board[i].score);
  });
});

const sampleOtlp = {
  resourceSpans: [
    {
      resource: { attributes: [{ key: "service.name", value: { stringValue: "sovereign-agents" } }] },
      scopeSpans: [
        {
          scope: { name: "next" },
          spans: [
            {
              traceId: "trace-1",
              spanId: "span-1",
              name: "GET /api/health",
              kind: 2,
              startTimeUnixNano: "1700000000000000000",
              endTimeUnixNano: "1700000000025000000",
              attributes: [{ key: "http.response.status_code", value: { intValue: 200 } }],
              status: { code: 1 },
            },
          ],
        },
      ],
    },
  ],
};

describe("OTLP collector", () => {
  test("normalizes spans and records collector counters", () => {
    const spans = parseOtlpTraces(sampleOtlp);
    expect(spans).toHaveLength(1);
    expect(spans[0].service).toBe("sovereign-agents");
    expect(spans[0].name).toBe("GET /api/health");
    expect(spans[0].durationMs).toBe(25);
    expect(spans[0].attributes["http.response.status_code"]).toBe(200);
    const result = recordOtlpTraces(sampleOtlp);
    expect(result.accepted).toBe(1);
    const snap = collectorSnapshot();
    expect(snap.totalSpans).toBe(1);
    expect(snap.services).toEqual(["sovereign-agents"]);
    expect(snap.recent).toHaveLength(1);
    expect(() => parseOtlpTraces({ resourceSpans: "bad" })).toThrow();
  });
});

describe("Decentraland adapter", () => {
  test("uses Catalyst reachability over HTTP and validates GLB/CID", async () => {
    const originalFetch = globalThis.fetch;
    const calls: string[] = [];
    process.env.DECENTRALAND_CONTENT_URL = "https://peer-testing.decentraland.org/content";
    process.env.DECENTRALAND_CATALYST_URL = "https://peer-testing.decentraland.org";
    delete process.env.DECENTRALAND_DEPLOY_API_URL;
    globalThis.fetch = (async (url: string | URL | Request) => {
      calls.push(String(url));
      return new Response(JSON.stringify({ healthy: true, configurations: { realmName: "testing" } }), { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    try {
      const auth = await decentralandAdapter.authenticate();
      expect(auth.authenticated).toBe(true);
      expect(auth.detail).toContain("peer-testing");
      expect(calls[0]).toBe("https://peer-testing.decentraland.org/about");
      expect((await decentralandAdapter.validateAsset({ platform: "pf-decentraland", format: "PNG" })).ok).toBe(false);
      expect((await decentralandAdapter.validateAsset({ platform: "pf-decentraland", format: "GLB", cid: "bafy..." })).ok).toBe(true);
      const deploy = await decentralandAdapter.deployAgent({ agentName: "A", agentId: "ag-a", region: "testing" });
      expect(deploy.ok).toBe(false);
      expect(deploy.error).toContain("DECENTRALAND_DEPLOY_API_URL");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
