import { beforeEach, describe, expect, test } from "bun:test";
import * as agentsRoute from "../../src/app/api/agents/route";
import * as prepareRoute from "../../src/app/api/agents/[id]/prepare-mint/route";
import * as genesisAgentRoute from "../../src/app/api/genesis/agents/[agentId]/route";
import * as presentationRoute from "../../src/app/api/genesis/agents/[agentId]/presentation/route";
import * as genesisRoute from "../../src/app/api/genesis/route";
import * as collectionsRoute from "../../src/app/api/genesis/collections/route";
import * as templatesRoute from "../../src/app/api/genesis/templates/route";
import * as verifiedRoute from "../../src/app/api/arena/verified/route";
import * as runtimeConnRoute from "../../src/app/api/agents/[id]/runtime-connection/route";
import * as grantsRoute from "../../src/app/api/agents/[id]/grants/route";
import * as leaderboardRoute from "../../src/app/api/arena/leaderboard/route";
import * as credentialsRoute from "../../src/app/api/arena/credentials/route";
import * as genesisCompleteRoute from "../../src/app/api/agents/[id]/genesis/complete/route";
import * as passportRoute from "../../src/app/api/agents/[id]/passport/route";
import * as db from "../../src/lib/db";
import { confirmGenesisMint } from "../../src/lib/genesis-protocol";
import { OWNER, OTHER, OWNER_ACCOUNT, OTHER_ACCOUNT, req, P, loginWith, claimFixtureAsOwner, body } from "../helpers";

const DRAFT = {
  name: "Protocol Test Agent",
  tagline: "API genesis test",
  description: "A complete draft description that is comfortably longer than forty characters for validation.",
  category: "assistant",
  capabilities: ["coding", "game"],
};

beforeEach(() => {
  db.resetDb();
  claimFixtureAsOwner();
});

async function createDraft(cookie: string) {
  const res = await agentsRoute.POST(req("/api/agents", "POST", DRAFT, cookie), undefined as never);
  expect(res.status).toBe(201);
  const j = await body(res);
  return j.agent.id as string;
}

describe("Genesis API — prepare-mint and lifecycle", () => {
  test("prepare-mint rejects a forged tier, signs a voucher for the assigned tier, and is idempotent", async () => {
    const cookie = await loginWith(OTHER_ACCOUNT);
    const id = await createDraft(cookie);

    const forged = await prepareRoute.POST(req(`/api/agents/${id}/prepare-mint`, "POST", { source: "creator", requestedTier: "elite" }, cookie), P({ id }));
    expect(forged.status).toBe(403);
    await forged.text();

    const ok = await prepareRoute.POST(req(`/api/agents/${id}/prepare-mint`, "POST", { source: "creator" }, cookie), P({ id }));
    expect(ok.status).toBe(201);
    const j = await body(ok);
    expect(j.record.tier).toBe("initiate");
    expect(j.record.editionNumber).toBe(1);
    expect(j.voucher.tier).toBe(0);
    expect(j.voucherSignature).toMatch(/^0x/);
    expect(j.lifecycle.state).toBe("AWAITING_SIGNATURE");

    const again = await prepareRoute.POST(req(`/api/agents/${id}/prepare-mint`, "POST", { source: "creator" }, cookie), P({ id }));
    expect(again.status).toBe(200);
    const j2 = await body(again);
    expect(j2.reused).toBe(true);
    expect(j2.voucher.nonce).toBe(j.voucher.nonce);
    expect(j2.record.editionNumber).toBe(1);

    // Reveal is locked until a real on-chain confirmation + metadata verification.
    const state = await genesisAgentRoute.GET(req(`/api/genesis/agents/${id}`), P({ agentId: id }));
    const stateJ = await body(state);
    expect(stateJ.revealUnlocked).toBe(false);
    expect(stateJ.lifecycle.state).toBe("AWAITING_SIGNATURE");

    const locked = await presentationRoute.POST(req(`/api/genesis/agents/${id}/presentation`, "POST", { action: "acknowledge" }, cookie), P({ agentId: id }));
    expect(locked.status).toBe(409);
    await locked.text();
  });

  test("after a verified mint the reveal unlocks, acknowledgement completes the lifecycle without a second mint", async () => {
    const cookie = await loginWith(OTHER_ACCOUNT);
    const id = await createDraft(cookie);
    await prepareRoute.POST(req(`/api/agents/${id}/prepare-mint`, "POST", { source: "creator" }, cookie), P({ id }));
    const confirmed = await confirmGenesisMint({
      agentId: id,
      actor: OTHER,
      txHash: `0x${"cd".repeat(32)}`,
      chainId: 31337,
      tokenId: "501",
      contractAddress: `0x${"33".repeat(20)}`,
      metadataURI: `https://agents.aiazimara.com/api/agents/${id}/metadata`,
      blockNumber: 55,
    });
    expect(confirmed.metadataVerified).toBe(true);
    const before = { status: confirmed.agent.status, tokenId: confirmed.agent.tokenId, mints: confirmed.agent.provenance.filter((p) => p.type === "minted").length };

    const state = await body(await genesisAgentRoute.GET(req(`/api/genesis/agents/${id}`), P({ agentId: id })));
    expect(state.revealUnlocked).toBe(true);
    expect(state.tier).toBe("initiate");
    expect(state.source).toBe("creator");
    expect(state.origin).toBe("Creator Genesis");
    expect(state.record.status).toBe("verified");
    expect(state.record.tokenId).toBe("501");

    const ack = await presentationRoute.POST(req(`/api/genesis/agents/${id}/presentation`, "POST", { action: "acknowledge" }, cookie), P({ agentId: id }));
    expect(ack.status).toBe(200);
    const ackJ = await body(ack);
    expect(ackJ.lifecycle.state).toBe("COMPLETE");
    expect(ackJ.record.revealAcknowledgedAt).toBeTruthy();
    // Acknowledging the presentation never mints again.
    const after = db.getAgentById(id)!;
    expect(after.status).toBe(before.status);
    expect(after.tokenId).toBe(before.tokenId);
    expect(after.provenance.filter((p) => p.type === "minted").length).toBe(before.mints);

    // A second prepare is refused.
    const second = await prepareRoute.POST(req(`/api/agents/${id}/prepare-mint`, "POST", { source: "creator" }, cookie), P({ id }));
    expect(second.status).toBe(409);
    await second.text();
  });

  test("prepare-mint requires ownership and a wallet session", async () => {
    const otherCookie = await loginWith(OTHER_ACCOUNT);
    const id = await createDraft(otherCookie);
    const unauth = await prepareRoute.POST(req(`/api/agents/${id}/prepare-mint`, "POST", { source: "creator" }), P({ id }));
    expect(unauth.status).toBe(401);
    await unauth.text();
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const notOwner = await prepareRoute.POST(req(`/api/agents/${id}/prepare-mint`, "POST", { source: "creator" }, ownerCookie), P({ id }));
    expect(notOwner.status).toBe(403);
    await notOwner.text();
  });

  test("owner attestation API clears a template gap, rejects >100% shares, and flows into the passport API", async () => {
    const otherCookie = await loginWith(OTHER_ACCOUNT);
    const id = await createDraft(otherCookie);
    const prepared = await prepareRoute.POST(req(`/api/agents/${id}/prepare-mint`, "POST", { source: "template", parentAgentId: "ag-atlas" }, otherCookie), P({ id }));
    expect(prepared.status).toBe(201);
    // Simulate a broken/legacy record with a missing parent field.
    const rec = db.db.genesisRecords.find((r) => r.agentId === id)!;
    rec.parentAgentId = null;
    rec.templateId = null;
    const agent = db.getAgentById(id)!;
    agent.status = "minted";
    agent.tokenId = "7001";

    const lockedPassport = await body(await passportRoute.GET(req(`/api/agents/${id}/passport`), P({ id })));
    expect(lockedPassport.genesis.gaps.map((g: { field: string }) => g.field)).toEqual(["parentTemplateId"]);

    const unauth = await genesisCompleteRoute.POST(req(`/api/agents/${id}/genesis/complete`, "POST", { field: "parentTemplateId", value: "ag-atlas" }), P({ id }));
    expect(unauth.status).toBe(401);
    await unauth.text();
    const wrongOwner = await genesisCompleteRoute.POST(req(`/api/agents/${id}/genesis/complete`, "POST", { field: "parentTemplateId", value: "ag-atlas" }, await loginWith(OWNER_ACCOUNT)), P({ id }));
    expect(wrongOwner.status).toBe(403);
    await wrongOwner.text();
    const wrongField = await genesisCompleteRoute.POST(req(`/api/agents/${id}/genesis/complete`, "POST", { field: "contributors", value: [{ address: OTHER, bps: 10000, role: "x" }] }, otherCookie), P({ id }));
    expect(wrongField.status).toBe(409);
    await wrongField.text();
    const over = await genesisCompleteRoute.POST(req(`/api/agents/${id}/genesis/complete`, "POST", { field: "contributors", value: [{ address: OTHER, bps: 6000 }, { address: OWNER, bps: 5000 }] }, otherCookie), P({ id }));
    expect(over.status).toBe(409);
    await over.text();

    const ok = await genesisCompleteRoute.POST(req(`/api/agents/${id}/genesis/complete`, "POST", { field: "parentTemplateId", value: "ag-atlas" }, otherCookie), P({ id }));
    expect(ok.status).toBe(201);
    const okJ = await body(ok);
    expect(okJ.completion.field).toBe("parentTemplateId");
    expect(okJ.gaps).toEqual([]);

    const again = await genesisCompleteRoute.POST(req(`/api/agents/${id}/genesis/complete`, "POST", { field: "parentTemplateId", value: "ag-atlas" }, otherCookie), P({ id }));
    expect(again.status).toBe(409);
    await again.text();

    const passport = await body(await passportRoute.GET(req(`/api/agents/${id}/passport`), P({ id })));
    expect(passport.genesis.gaps).toEqual([]);
    expect(passport.genesis.completions.length).toBe(1);
    expect(passport.genesis.sealed.parentAgentId).toBeNull();
    expect(passport.genesis.sealed.templateId).toBeNull();
    const gapState = await body(await genesisCompleteRoute.GET(req(`/api/agents/${id}/genesis/complete`), P({ id })));
    expect(gapState.gaps).toEqual([]);
    expect(gapState.sealed.parentAgentId).toBeNull();
  });

  test("genesis overview exposes authoritative origins and legacy agents are clearly labelled", async () => {
    const res = await genesisRoute.GET();
    const j = await body(res);
    expect(j.sources.creator).toBe("Creator Genesis");
    expect(j.tiers.length).toBe(5);
    expect(j.agents.some((a: { genesisLegacy: boolean }) => a.genesisLegacy)).toBe(true);
    const seeded = j.agents.find((a: { id: string }) => a.id === "ag-atlas");
    expect(seeded.genesisOriginLabel).toMatch(/Legacy/);
  });
});

describe("Genesis collections & templates admin API", () => {
  test("only admins can create collections; status can be published and paused", async () => {
    const unauth = await collectionsRoute.POST(req("/api/genesis/collections", "POST", { name: "Official" }));
    expect(unauth.status).toBe(401);
    await unauth.text();
    const otherCookie = await loginWith(OTHER_ACCOUNT);
    const forbidden = await collectionsRoute.POST(req("/api/genesis/collections", "POST", { name: "Official" }, otherCookie), undefined as never);
    expect(forbidden.status).toBe(403);
    await forbidden.text();

    const adminCookie = await loginWith(OWNER_ACCOUNT);
    const created = await collectionsRoute.POST(req("/api/genesis/collections", "POST", { name: "Obsidian Lineage", description: "Season one", supplyCap: 50, status: "draft" }, adminCookie), undefined as never);
    expect(created.status).toBe(201);
    const c = (await body(created)).collection;
    expect(c.status).toBe("draft");
    expect(c.tiers.length).toBe(5);

    const published = await collectionsRoute.PATCH(req("/api/genesis/collections", "PATCH", { id: c.id, status: "published" }, adminCookie), undefined as never);
    expect(published.status).toBe(200);
    expect((await body(published)).collection.status).toBe("published");

    const list = await body(await collectionsRoute.GET());
    expect(list.collections.some((x: { id: string }) => x.id === c.id)).toBe(true);
  });

  test("admin can create a genesis template and non-admins cannot", async () => {
    const adminCookie = await loginWith(OWNER_ACCOUNT);
    const otherCookie = await loginWith(OTHER_ACCOUNT);
    expect((await templatesRoute.POST(req("/api/genesis/templates", "POST", { name: "X", capabilities: ["coding"] }, otherCookie), undefined as never)).status).toBe(403);
    const created = await templatesRoute.POST(req("/api/genesis/templates", "POST", { name: "Coder Blueprint", capabilities: ["coding"], license: "Attribution required" }, adminCookie), undefined as never);
    expect(created.status).toBe(201);
    const tpl = (await body(created)).template;
    expect(tpl.capabilities).toEqual(["coding"]);
    expect(tpl.active).toBe(true);
    const list = await body(await templatesRoute.GET());
    expect(list.templates.some((x: { id: string }) => x.id === tpl.id)).toBe(true);
  });
});

describe("Runtime connection, grants and verified Arena API", () => {
  test("runtime connection is owner-only, hides the private system prompt, and grants are scoped/revocable", async () => {
    const atlas = db.getAgentById("ag-atlas")!;
    atlas.capabilities = ["coding", "game"];
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const otherCookie = await loginWith(OTHER_ACCOUNT);

    const payload = {
      adapter: "openai_compatible",
      endpoint: "https://api.example.com/v1",
      model: "test-model",
      systemPrompt: "PRIVATE SYSTEM PROMPT - DO NOT LEAK",
      capabilities: ["coding"],
      allowedTools: ["code_sandbox"],
    };

    const unauth = await runtimeConnRoute.POST(req("/api/agents/ag-atlas/runtime-connection", "POST", payload), P({ id: "ag-atlas" }));
    expect(unauth.status).toBe(401);
    await unauth.text();
    const notOwner = await runtimeConnRoute.POST(req("/api/agents/ag-atlas/runtime-connection", "POST", payload, otherCookie), P({ id: "ag-atlas" }));
    expect(notOwner.status).toBe(403);
    await notOwner.text();

    const configured = await runtimeConnRoute.POST(req("/api/agents/ag-atlas/runtime-connection", "POST", payload, ownerCookie), P({ id: "ag-atlas" }));
    expect(configured.status).toBe(201);
    const configuredJ = await body(configured);
    expect(configuredJ.connection.adapter).toBe("openai_compatible");
    expect(configuredJ.connection.allowedTools).toEqual(["code_sandbox"]);
    expect(JSON.stringify(configuredJ)).not.toContain("PRIVATE SYSTEM PROMPT");

    const publicView = await body(await runtimeConnRoute.GET(req("/api/agents/ag-atlas/runtime-connection"), P({ id: "ag-atlas" })));
    expect(JSON.stringify(publicView)).not.toContain("PRIVATE SYSTEM PROMPT");
    expect(publicView.connection.hasSystemPrompt).toBe(true);

    // Invalid tool is rejected.
    const bad = await runtimeConnRoute.POST(req("/api/agents/ag-atlas/runtime-connection", "POST", { ...payload, allowedTools: ["rm -rf"] }, ownerCookie), P({ id: "ag-atlas" }));
    expect(bad.status).toBe(400);
    await bad.text();

    // Delegated execution grant.
    const deniedGrant = await grantsRoute.POST(req("/api/agents/ag-atlas/grants", "POST", { address: OTHER, capabilities: ["coding"] }, otherCookie), P({ id: "ag-atlas" }));
    expect(deniedGrant.status).toBe(403);
    await deniedGrant.text();
    const grant = await grantsRoute.POST(req("/api/agents/ag-atlas/grants", "POST", { address: OTHER, capabilities: ["coding"] }, ownerCookie), P({ id: "ag-atlas" }));
    expect(grant.status).toBe(201);
    const grantJ = await body(grant);
    expect(grantJ.grant.tools).toEqual(["code_sandbox"]);
    const list = await body(await grantsRoute.GET(req("/api/agents/ag-atlas/grants", "GET", undefined, ownerCookie), P({ id: "ag-atlas" })));
    expect(list.grants.length).toBe(1);
    const revoke = await grantsRoute.DELETE(req("/api/agents/ag-atlas/grants", "DELETE", undefined, ownerCookie), P({ id: "ag-atlas" }));
    expect(revoke.status).toBe(200);
    expect((await body(revoke)).revoked).toBe(1);
  });

  test("POST /api/arena/verified requires a session and rejects agents without a connected runtime", async () => {
    const unauth = await verifiedRoute.POST(req("/api/arena/verified", "POST", { mode: "coding_challenge", agentAId: "ag-atlas", agentBId: "ag-nyx" }));
    expect(unauth.status).toBe(401);
    await unauth.text();

    const cookie = await loginWith(OWNER_ACCOUNT);
    const res = await verifiedRoute.POST(req("/api/arena/verified", "POST", { mode: "coding_challenge", agentAId: "ag-atlas", agentBId: "ag-nyx" }, cookie));
    expect(res.status).toBe(409);
    const j = await body(res);
    expect(j.code).toBe("runtime_not_connected");
    expect(db.db.arenaMatches.length).toBe(0);
  });

  test("exhibition matches are labelled, excluded from verified credentials and leaderboards flag exhibitions", async () => {
    const cookie = await loginWith(OWNER_ACCOUNT);
    const matchesRoute = await import("../../src/app/api/arena/matches/route");
    const res = await matchesRoute.POST(req("/api/arena/matches", "POST", { agentAId: "ag-atlas", agentBId: "ag-nyx", world: "combat", seed: "api-sim" }, cookie));
    expect(res.status).toBe(201);
    const j = await body(res);
    expect(j.match.engine).toBe("simulation");
    expect(j.match.verified).toBe(false);
    expect(j.match.label).toBe("Exhibition (simulated)");

    const allCreds = await body(await credentialsRoute.GET(req("/api/arena/credentials")));
    expect(allCreds.credentials.length).toBe(1);
    expect(allCreds.credentials[0].verified).toBe(false);
    expect(allCreds.credentials[0].kind).toBe("exhibition");
    const verified = await body(await credentialsRoute.GET(req("/api/arena/credentials?verified=1")));
    expect(verified.credentials.length).toBe(0);

    const board = await body(await leaderboardRoute.GET(req("/api/arena/leaderboard?world=combat")));
    expect(board.verified).toBe(false);
    expect(board.exhibitionOnly).toBe(true);
    expect(board.leaderboard.every((r: { exhibitionOnly: boolean }) => r.exhibitionOnly)).toBe(true);

    const stats = (await import("../../src/lib/arena")).agentArenaStats("ag-atlas");
    expect(stats.rank).toBe("Unverified");
    expect(stats.exhibitionMatches).toBe(1);
    expect(stats.verifiedMatches).toBe(0);
  });
});
