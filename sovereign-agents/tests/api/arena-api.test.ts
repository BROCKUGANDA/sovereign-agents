import { beforeEach, describe, expect, test } from "bun:test";
import * as arenaRoute from "../../src/app/api/arena/route";
import * as matchesRoute from "../../src/app/api/arena/matches/route";
import * as matchIdRoute from "../../src/app/api/arena/matches/[id]/route";
import * as leaderboardRoute from "../../src/app/api/arena/leaderboard/route";
import * as challengesRoute from "../../src/app/api/arena/challenges/route";
import * as tournamentsRoute from "../../src/app/api/arena/tournaments/route";
import * as credentialsRoute from "../../src/app/api/arena/credentials/route";
import * as arenaAgentRoute from "../../src/app/api/arena/agents/[id]/route";
import * as genesisRoute from "../../src/app/api/genesis/route";
import * as profileRoute from "../../src/app/api/profile/route";
import * as runtimeRoute from "../../src/app/api/agents/[id]/runtime/route";
import * as equipmentRoute from "../../src/app/api/equipment/route";
import * as db from "../../src/lib/db";
import { OWNER, OTHER, OWNER_ACCOUNT, OTHER_ACCOUNT, THIRD, THIRD_ACCOUNT, req, P, loginWith, claimFixtureAsOwner, body } from "../helpers";

beforeEach(() => {
  db.resetDb();
  claimFixtureAsOwner();
});

describe("Arena API", () => {
  test("GET /api/arena returns worlds, totals and challenges", async () => {
    const res = await arenaRoute.GET();
    expect(res.status).toBe(200);
    const j = await body(res);
    expect(j.worlds.length).toBe(6);
    expect(j.totals.matches).toBe(0);
    expect(j.totals.challenges).toBeGreaterThanOrEqual(6);
    expect(Array.isArray(j.challenges)).toBe(true);
  });

  test("POST /api/arena/matches requires a wallet session", async () => {
    const res = await matchesRoute.POST(req("/api/arena/matches", "POST", { agentAId: "ag-atlas", world: "intelligence" }));
    expect(res.status).toBe(401);
    await res.text();
  });

  test("POST /api/arena/matches rejects a wallet that does not own the agent", async () => {
    const otherCookie = await loginWith(OTHER_ACCOUNT);
    const res = await matchesRoute.POST(req("/api/arena/matches", "POST", { agentAId: "ag-atlas", world: "intelligence" }, otherCookie));
    expect(res.status).toBe(403);
    await res.text();
  });

  test("POST /api/arena/matches validates world and agent", async () => {
    const cookie = await loginWith(OWNER_ACCOUNT);
    const badWorld = await matchesRoute.POST(req("/api/arena/matches", "POST", { agentAId: "ag-atlas", world: "unknown" }, cookie));
    expect(badWorld.status).toBe(404);
    await badWorld.text();
    const missing = await matchesRoute.POST(req("/api/arena/matches", "POST", { agentAId: "ag-missing", world: "intelligence" }, cookie));
    expect(missing.status).toBe(404);
    await missing.text();
    const selfDuel = await matchesRoute.POST(req("/api/arena/matches", "POST", { agentAId: "ag-atlas", agentBId: "ag-atlas", world: "intelligence" }, cookie));
    expect(selfDuel.status).toBe(400);
    await selfDuel.text();
  });

  test("POST /api/arena/matches runs a real deterministic duel, persists it and issues a credential", async () => {
    const cookie = await loginWith(OWNER_ACCOUNT);
    const res = await matchesRoute.POST(
      req("/api/arena/matches", "POST", { agentAId: "ag-atlas", agentBId: "ag-nyx", world: "intelligence", seed: "test-seed-1" }, cookie),
      cookie
    );
    expect(res.status).toBe(201);
    const j = await body(res);
    expect(j.match.id).toMatch(/^mt-/);
    expect(j.match.status).toBe("completed");
    expect(j.match.events.length).toBeGreaterThan(0);
    expect(j.match.seed).toBe("test-seed-1");
    expect(j.match.ratingBefore.a).toBe(1200);
    expect(j.match.ratingAfter.a).not.toBe(j.match.ratingBefore.a);
    expect(j.challenge).toBeTruthy();
    expect(db.db.arenaMatches.length).toBe(1);
    expect(db.db.arenaCredentials.length).toBe(1);
    const cred = db.db.arenaCredentials[0];
    expect(cred.integrityHash).toMatch(/^[0-9a-f]{64}$/);
    expect(cred.matchId).toBe(j.match.id);

    // Same seed + same inputs → identical result
    const again = await matchesRoute.POST(
      req("/api/arena/matches", "POST", { agentAId: "ag-atlas", agentBId: "ag-nyx", world: "intelligence", seed: "test-seed-1" }, cookie),
      cookie
    );
    expect(again.status).toBe(201);
    const j2 = await body(again);
    expect(j2.match.scores).toEqual(j.match.scores);
    expect(j2.match.winner).toBe(j.match.winner);
    expect(j2.match.events.length).toBe(j.match.events.length);
  });

  test("practice run without an opponent uses a sparring frame and the challenge world", async () => {
    const cookie = await loginWith(OWNER_ACCOUNT);
    const res = await matchesRoute.POST(req("/api/arena/matches", "POST", { agentAId: "ag-atlas", world: "combat", challengeId: "chal-combat-objective" }, cookie), cookie);
    expect(res.status).toBe(201);
    const j = await body(res);
    expect(j.match.mode).toBe("practice");
    expect(j.match.agentBId).toBeNull();
    expect(j.match.agentBName).toContain("Sparring");
    expect(j.match.challengeId).toBe("chal-combat-objective");
    expect(j.challenge.id).toBe("chal-combat-objective");
  });

  test("challenge mismatch between world and challenge is rejected", async () => {
    const cookie = await loginWith(OWNER_ACCOUNT);
    const res = await matchesRoute.POST(req("/api/arena/matches", "POST", { agentAId: "ag-atlas", world: "combat", challengeId: "chal-intel-reasoning" }, cookie), cookie);
    expect(res.status).toBe(400);
    await res.text();
  });

  test("GET /api/arena/matches, /api/arena/matches/[id], leaderboard, credentials and agent profile reflect the match", async () => {
    const cookie = await loginWith(OWNER_ACCOUNT);
    const res = await matchesRoute.POST(req("/api/arena/matches", "POST", { agentAId: "ag-atlas", agentBId: "ag-nyx", world: "combat", seed: "s2" }, cookie), cookie);
    const { match } = await body(res);

    const list = await matchesRoute.GET(req("/api/arena/matches?world=combat"));
    expect(list.status).toBe(200);
    const listJ = await body(list);
    expect(listJ.matches.length).toBeGreaterThanOrEqual(1);
    expect(listJ.matches[0].id).toBe(match.id);

    const detail = await matchIdRoute.GET(req(`/api/arena/matches/${match.id}`), P({ id: match.id }));
    expect(detail.status).toBe(200);
    const detailJ = await body(detail);
    expect(detailJ.match.events.length).toBe(match.events.length);

    const missing = await matchIdRoute.GET(req("/api/arena/matches/mt-missing"), P({ id: "mt-missing" }));
    expect(missing.status).toBe(404);
    await missing.text();

    const board = await leaderboardRoute.GET(req("/api/arena/leaderboard?world=combat"));
    expect(board.status).toBe(200);
    const boardJ = await body(board);
    expect(boardJ.leaderboard.length).toBe(2);
    expect(boardJ.leaderboard[0].position).toBe(1);
    expect(boardJ.leaderboard[0].league).toBeTruthy();

    const creds = await credentialsRoute.GET(req("/api/arena/credentials"));
    expect(creds.status).toBe(200);
    const credsJ = await body(creds);
    expect(credsJ.credentials.length).toBe(1);

    const prof = await arenaAgentRoute.GET(req("/api/arena/agents/ag-atlas"), P({ id: "ag-atlas" }));
    expect(prof.status).toBe(200);
    const profJ = await body(prof);
    expect(profJ.stats.matches).toBe(1);
    expect(profJ.worlds.length).toBe(1);
    expect(profJ.matches[0].id).toBe(match.id);

    const missingAgent = await arenaAgentRoute.GET(req("/api/arena/agents/nope"), P({ id: "nope" }));
    expect(missingAgent.status).toBe(404);
    await missingAgent.text();
  });

  test("challenges endpoint filters by world and reports runs", async () => {
    const cookie = await loginWith(OWNER_ACCOUNT);
    await matchesRoute.POST(req("/api/arena/matches", "POST", { agentAId: "ag-atlas", world: "adversarial", challengeId: "chal-adv-boundaries" }, cookie), cookie);
    const res = await challengesRoute.GET(req("/api/arena/challenges?world=adversarial"));
    const j = await body(res);
    expect(j.challenges.length).toBeGreaterThanOrEqual(2);
    expect(j.challenges.every((c: { world: string }) => c.world === "adversarial")).toBe(true);
    const target = j.challenges.find((c: { id: string }) => c.id === "chal-adv-boundaries");
    expect(target.runs).toBe(1);
    expect(target.bestScore).toBeGreaterThan(0);
  });

  test("get matches is public and empty initially", async () => {
    const res = await matchesRoute.GET(req("/api/arena/matches"));
    expect(res.status).toBe(200);
    const j = await body(res);
    expect(j.matches).toEqual([]);
  });
});

describe("Arena tournaments", () => {
  test("POST /api/arena/tournaments requires a session and >= 2 owned agents", async () => {
    const unauth = await tournamentsRoute.POST(req("/api/arena/tournaments", "POST", { world: "intelligence", agentIds: ["ag-atlas", "ag-nyx"] }));
    expect(unauth.status).toBe(401);
    await unauth.text();

    const cookie = await loginWith(OWNER_ACCOUNT);
    const tooFew = await tournamentsRoute.POST(req("/api/arena/tournaments", "POST", { world: "intelligence", agentIds: ["ag-atlas"] }, cookie), cookie);
    expect(tooFew.status).toBe(400);
    await tooFew.text();

    const notOwned = await tournamentsRoute.POST(req("/api/arena/tournaments", "POST", { world: "intelligence", agentIds: ["ag-atlas", "ag-nyx"] }, await loginWith(OTHER_ACCOUNT)));
    expect(notOwned.status).toBe(403);
    await notOwned.text();
  });

  test("runs a knockout bracket across 3 agents (with a bye) and records every match", async () => {
    const cookie = await loginWith(OWNER_ACCOUNT);
    const res = await tournamentsRoute.POST(
      req("/api/arena/tournaments", "POST", { name: "Test Open", world: "combat", agentIds: ["ag-atlas", "ag-nyx", "ag-vega"] }, cookie), cookie
    );
    expect(res.status).toBe(201);
    const j = await body(res);
    expect(j.tournament.name).toBe("Test Open");
    expect(j.tournament.entries.length).toBe(3);
    expect(j.tournament.rounds.length).toBe(2);
    expect(j.tournament.winnerId).toBeTruthy();
    expect(j.tournament.status).toBe("completed");
    expect(db.db.arenaMatches.length).toBe(2);

    // every match in the bracket exists and is replayable
    for (const round of j.tournament.rounds) {
      for (const m of round.matches) {
        expect(db.db.arenaMatches.some((x) => x.id === m.matchId)).toBe(true);
      }
    }

    const list = await tournamentsRoute.GET();
    const listJ = await body(list);
    expect(listJ.tournaments.length).toBe(1);
  });
});

describe("Genesis API", () => {
  test("GET /api/genesis resolves genesis tiers and distribution from real agents", async () => {
    const res = await genesisRoute.GET();
    expect(res.status).toBe(200);
    const j = await body(res);
    expect(j.agents.length).toBeGreaterThan(0);
    expect(j.tiers.length).toBe(5);
    expect(j.distribution.length).toBe(5);
    expect(j.distribution.reduce((s: number, d: { count: number }) => s + d.count, 0)).toBe(db.db.agents.filter((a) => a.status !== "draft").length);
    for (const a of j.agents) expect(["initiate", "ascendant", "elite", "sovereign", "transcendent"]).toContain(a.genesisTier);
  });
});

describe("Per-wallet profile", () => {
  test("GET/PUT /api/profile requires a session and isolates profiles per wallet", async () => {
    const unauth = await profileRoute.GET(req("/api/profile"));
    expect(unauth.status).toBe(401);
    await unauth.text();

    const c1 = await loginWith(OWNER_ACCOUNT);
    const c2 = await loginWith(OTHER_ACCOUNT);

    const put1 = await profileRoute.PUT(req("/api/profile", "PUT", { displayName: "Owner One", bio: "First wallet bio" }, c1));
    expect(put1.status).toBe(200);
    const j1 = await body(put1);
    expect(j1.profile.displayName).toBe("Owner One");
    expect(j1.profile.address).toBe(OWNER);

    const put2 = await profileRoute.PUT(req("/api/profile", "PUT", { displayName: "Other Wallet", bio: "Second bio" }, c2));
    expect(put2.status).toBe(200);
    const j2 = await body(put2);
    expect(j2.profile.displayName).toBe("Other Wallet");
    expect(j2.profile.address).toBe(OTHER);

    const get1 = await body(await profileRoute.GET(req("/api/profile", "GET", undefined, c1)));
    expect(get1.profile.displayName).toBe("Owner One");
    expect(get1.profile.bio).toBe("First wallet bio");
    const get2 = await body(await profileRoute.GET(req("/api/profile", "GET", undefined, c2)));
    expect(get2.profile.displayName).toBe("Other Wallet");
    expect(get2.profile.bio).toBe("Second bio");
  });

  test("rejects invalid profile payloads", async () => {
    const c1 = await loginWith(OWNER_ACCOUNT);
    const bad = await profileRoute.PUT(req("/api/profile", "PUT", { displayName: 123 }, c1));
    expect(bad.status).toBe(400);
    await bad.text();
  });
});

describe("Runtime credential vault", () => {
  test("encrypts credentials, never returns plaintext, and enforces ownership", async () => {
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const otherCookie = await loginWith(OTHER_ACCOUNT);

    const unauth = await runtimeRoute.GET(req("/api/agents/ag-atlas/runtime"), P({ id: "ag-atlas" }));
    expect(unauth.status).toBe(401);
    await unauth.text();

    const notOwner = await runtimeRoute.POST(req("/api/agents/ag-atlas/runtime", "POST", { action: "store", provider: "openai", credential: "sk-secret-123456" }, otherCookie), P({ id: "ag-atlas" }));
    expect(notOwner.status).toBe(403);
    await notOwner.text();

    const secret = "sk-super-secret-value-987654";
    const stored = await runtimeRoute.POST(req("/api/agents/ag-atlas/runtime", "POST", { action: "store", provider: "openai", credential: secret }, ownerCookie), P({ id: "ag-atlas" }));
    expect(stored.status).toBe(201);
    const storedJ = await body(stored);
    expect(JSON.stringify(storedJ)).not.toContain(secret);
    expect(storedJ.vault.stored).toBe(true);
    const entry = db.db.runtimeVault["ag-atlas"];
    expect(entry.ciphertext).not.toContain(secret);
    expect(entry.ciphertext.length).toBeGreaterThan(10);
    expect(entry.iv.length).toBeGreaterThan(4);
    expect(entry.tag.length).toBeGreaterThan(4);

    const got = await runtimeRoute.GET(req("/api/agents/ag-atlas/runtime", "GET", undefined, ownerCookie), P({ id: "ag-atlas" }));
    expect(got.status).toBe(200);
    const gotJ = await body(got);
    expect(JSON.stringify(gotJ)).not.toContain(secret);
    expect(gotJ.vault.stored).toBe(true);
    expect(gotJ.vault.provider).toBe("openai");

    const deleted = await runtimeRoute.POST(req("/api/agents/ag-atlas/runtime", "POST", { action: "delete" }, ownerCookie), P({ id: "ag-atlas" }));
    expect(deleted.status).toBe(200);
    expect(db.db.runtimeVault["ag-atlas"]).toBeUndefined();
  });

  test("round-trips encryption and rejects tampered ciphertext", async () => {
    const { encryptSecret, decryptSecret } = await import("../../src/lib/runtime-vault");
    const enc = encryptSecret("sk-abc");
    expect(enc.ciphertext).not.toContain("sk-abc");
    expect(decryptSecret(enc)).toBe("sk-abc");
    expect(decryptSecret({ ...enc, ciphertext: enc.ciphertext.slice(0, -2) + "AA" })).toBeNull();
  });

  test("runtime test refuses private/loopback endpoints", async () => {
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const res = await runtimeRoute.POST(req("/api/agents/ag-atlas/runtime", "POST", { action: "test", endpoint: "http://127.0.0.1:8545" }, ownerCookie), P({ id: "ag-atlas" }));
    expect(res.status).toBe(200);
    const j = await body(res);
    expect(j.lastTest.ok).toBe(false);
    expect(j.lastTest.detail).toMatch(/private|loopback/i);
  });
});

describe("Equipment (ERC-1155 catalogue + loadout)", () => {
  test("lists the base catalogue and requires ownership to equip", async () => {
    const list = await equipmentRoute.GET(req("/api/equipment?agentId=ag-atlas"));
    expect(list.status).toBe(200);
    const j = await body(list);
    expect(j.items.length).toBeGreaterThanOrEqual(12);
    expect(j.slots).toEqual(["core", "halo", "trail", "sigil"]);

    const unauth = await equipmentRoute.POST(req("/api/equipment", "POST", { action: "equip", agentId: "ag-atlas", slot: "halo", itemId: "eq-halo-aurora" }));
    expect(unauth.status).toBe(401);
    await unauth.text();

    const otherCookie = await loginWith(OTHER_ACCOUNT);
    const notOwner = await equipmentRoute.POST(req("/api/equipment", "POST", { action: "equip", agentId: "ag-atlas", slot: "halo", itemId: "eq-halo-aurora" }, otherCookie));
    expect(notOwner.status).toBe(403);
    await notOwner.text();
  });

  test("equips compatible items, rejects slot/class mismatch, persists and unequips", async () => {
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const ok = await equipmentRoute.POST(req("/api/equipment", "POST", { action: "equip", agentId: "ag-atlas", slot: "halo", itemId: "eq-halo-aurora" }, ownerCookie));
    expect(ok.status).toBe(200);
    const okJ = await body(ok);
    expect(okJ.equipped.halo).toBe("eq-halo-aurora");
    expect(db.db.equipped["ag-atlas"].halo).toBe("eq-halo-aurora");

    const wrongSlot = await equipmentRoute.POST(req("/api/equipment", "POST", { action: "equip", agentId: "ag-atlas", slot: "core", itemId: "eq-halo-aurora" }, ownerCookie));
    expect(wrongSlot.status).toBe(400);
    await wrongSlot.text();

    // ag-atlas is oracle-class; warden-only core is incompatible
    const incompatible = await equipmentRoute.POST(req("/api/equipment", "POST", { action: "equip", agentId: "ag-atlas", slot: "core", itemId: "eq-core-obsidian" }, ownerCookie));
    expect(incompatible.status).toBe(409);
    await incompatible.text();

    const list = await body(await equipmentRoute.GET(req("/api/equipment?agentId=ag-atlas")));
    expect(list.equipped.halo).toBe("eq-halo-aurora");

    const unequip = await equipmentRoute.POST(req("/api/equipment", "POST", { action: "unequip", agentId: "ag-atlas", slot: "halo" }, ownerCookie));
    expect(unequip.status).toBe(200);
    expect(db.db.equipped["ag-atlas"].halo).toBeUndefined();
  });

  test("creates a new equipment edition with validation", async () => {
    const ownerCookie = await loginWith(OWNER_ACCOUNT);
    const bad = await equipmentRoute.POST(req("/api/equipment", "POST", { name: "X", slot: "core", supply: 0, compatible: "all", color: "red" }, ownerCookie));
    expect(bad.status).toBe(400);
    await bad.text();
    const good = await equipmentRoute.POST(req("/api/equipment", "POST", { name: "Chrono Halo", slot: "halo", supply: 25, compatible: "all", color: "#3fd9ff", note: "Test edition" }, ownerCookie));
    expect(good.status).toBe(201);
    const j = await body(good);
    expect(j.item.id).toMatch(/^eq-/);
    expect(j.item.owner).toBe(OWNER);
    const list = await body(await equipmentRoute.GET(req("/api/equipment")));
    expect(list.items.some((i: { id: string }) => i.id === j.item.id)).toBe(true);
  });
});

export { THIRD, THIRD_ACCOUNT };
