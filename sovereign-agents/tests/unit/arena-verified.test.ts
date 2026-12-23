import { beforeEach, describe, expect, test } from "bun:test";
import { privateKeyToAccount } from "viem/accounts";
import * as db from "../../src/lib/db";
import { connectRuntime, authorizeExecution, grantRuntimeAccess, revokeRuntimeGrants, getCurrentRuntimeFingerprint } from "../../src/lib/arena/runtime-registry";
import { setRuntimeCredential } from "../../src/lib/runtime-vault";
import { runVerifiedArena, currentVerifiedCredentials, verifiedCapabilityIds, verifyCredentialSignature, VERIFIED_CHALLENGES } from "../../src/lib/arena/verified";
import { RuntimeConfigError, type RuntimeAdapter, type RuntimeObservation, type AgentAction } from "../../src/lib/arena/runtime";
import { runJavaScriptSandbox } from "../../src/lib/arena/sandbox";
import { createStrategyState, applyStrategyAction, validActions, playerForTurn, strategyWinner, strategyScores, isStrategyDone } from "../../src/lib/arena/strategy-env";
import { getContent } from "../../src/lib/content";
import { getAgentRating, agentArenaStats, leaderboard } from "../../src/lib/arena";

const OWNER = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
const OTHER = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");

const CORRECT_CODE = `function solve(nums, target) {
  for (let i = 0; i < nums.length; i++) {
    for (let j = i + 1; j < nums.length; j++) {
      if (nums[i] + nums[j] === target) return [i, j];
    }
  }
  return [];
}`;

/** TEST-ONLY fake runtime: deterministic, clearly not an LLM. It is injected only via testDeps. */
function fakeAdapter(kind: "coding" | "strategy" | "garbage"): RuntimeAdapter {
  return {
    kind: "openai_compatible",
    async initialize(config) {
      return { id: "test-session", agentId: config.agentId, runtimeFingerprint: config.runtimeFingerprint, model: config.connection.model, startedAt: new Date().toISOString() };
    },
    async getCapabilities() {
      return ["coding", "game"];
    },
    async observe(_s, obs) {
      return obs;
    },
    async act(_s, obs: RuntimeObservation): Promise<AgentAction> {
      if (obs.kind === "coding_task") {
        if (kind === "garbage") return { kind: "code", code: "not valid javascript {{{" };
        if (kind === "strategy") return { kind: "code", code: "function solve(){ return [9,9]; }" };
        return { kind: "code", code: CORRECT_CODE };
      }
      return { kind: "strategy", move: kind === "garbage" ? "nonsense" : obs.validActions[0] ?? "pass" };
    },
    async execute(_s, action) {
      return action;
    },
    async getHealth() {
      return { ok: true, detail: "test" };
    },
    async terminate() {},
  };
}

function setupAgents() {
  for (const id of ["ag-atlas", "ag-nyx"]) {
    const a = db.getAgentById(id)!;
    a.status = "minted";
    a.owner = OWNER.address;
    a.capabilities = ["coding", "game"];
    a.tokenId = a.tokenId ?? (id === "ag-atlas" ? "1" : "2");
    a.chainId = 31337;
    a.contract = `0x${"22".repeat(20)}`;
    a.version = "1.0.0";
  }
  for (const id of ["ag-atlas", "ag-nyx"]) {
    connectRuntime(id, OWNER.address, {
      adapter: "openai_compatible",
      endpoint: "https://api.example.com/v1",
      model: "test-model",
      capabilities: ["coding", "game"],
      allowedTools: ["code_sandbox", "strategy_actions"],
      maxExecutionTimeMs: 10000,
    });
  }
}

beforeEach(() => {
  db.resetDb();
  db.db.adminRoles = { [OWNER.address.toLowerCase()]: "owner" };
  setupAgents();
});

describe("sandboxed JavaScript execution", () => {
  test("correct code passes every hidden test and returns no expected values", async () => {
    const tests = VERIFIED_CHALLENGES[0].tests;
    const res = await runJavaScriptSandbox({ code: CORRECT_CODE, tests, timeoutMs: 3000 });
    expect(res.ok).toBe(true);
    expect(res.passed).toBe(tests.length);
    expect(res.total).toBe(tests.length);
    expect(res.hardened).toBe(false); // process-isolated, documented as not container-hardened
    for (const c of res.cases) {
      expect(c.ok).toBe(true);
      expect("expected" in c).toBe(false);
    }
  });

  test("wrong code fails; invalid syntax returns structured error; timeout is contained", async () => {
    const tests = VERIFIED_CHALLENGES[0].tests;
    const wrong = await runJavaScriptSandbox({ code: "function solve(){ return [0, 1]; }", tests, timeoutMs: 3000 });
    expect(wrong.ok).toBe(true);
    expect(wrong.passed).toBeLessThan(wrong.total);
    const syntax = await runJavaScriptSandbox({ code: "function solve( {", tests, timeoutMs: 3000 });
    expect(syntax.ok).toBe(false);
    expect(syntax.error).toBeTruthy();
    const loop = await runJavaScriptSandbox({ code: "function solve(){ while(true){} }", tests: [{ name: "t", args: [], expected: null }], timeoutMs: 400 });
    expect(loop.ok).toBe(false);
    expect(loop.timedOut).toBe(true);
  });

  test("sandbox context exposes no require, process, fetch or fs", async () => {
    const tests = [{ name: "no process", args: [], expected: null }];
    const code = "function solve(){ if (typeof process !== 'undefined' || typeof require !== 'undefined' || typeof fetch !== 'undefined') return 'leak'; return 'safe'; }";
    // `safe` does not equal null → test fails but no exception/leak occurs.
    const res = await runJavaScriptSandbox({ code, tests, timeoutMs: 2000 });
    expect(res.ok).toBe(true);
    expect(res.cases[0].got).toContain("safe");
    const code2 = "function solve(){ return String(typeof process) + ':' + String(typeof require) + ':' + String(typeof fetch); }";
    const res2 = await runJavaScriptSandbox({ code: code2, tests: [{ name: "types", args: [], expected: "undefined:undefined:undefined" }], timeoutMs: 2000 });
    expect(res2.passed).toBe(1);
  });
});

describe("turn-based strategy environment", () => {
  test("actions are server-validated, deterministic and produce a winner", () => {
    const s = createStrategyState();
    expect(playerForTurn(s)).toBe("a");
    expect(validActions(s, "a")).toContain("claim:0");
    // B cannot act out of turn.
    expect(() => applyStrategyAction(s, "b", "claim:0")).toThrow();
    const a1 = applyStrategyAction(s, "a", "claim:0");
    expect(a1.ok).toBe(true);
    expect(a1.nextPlayer).toBe("b");
    const b1 = applyStrategyAction(s, "b", "contest:0");
    expect(b1.ok).toBe(true);
    expect(s.nodes[0].owner).toBe(1);
    expect(s.nodes[0].locked).toBe(true);
    const b2 = applyStrategyAction(s, "a", "claim:1");
    expect(b2.ok).toBe(true);
    // Invalid action forfeits the turn.
    const invalid = applyStrategyAction(s, "b", "claim:999");
    expect(invalid.ok).toBe(false);
    expect(s.invalidActions.b).toBe(1);
    // Replay the same state to completion deterministically.
    const play = () => {
      const st = createStrategyState();
      const moves: Record<string, number> = { a: 0, b: 0 };
      while (!isStrategyDone(st)) {
        const p = playerForTurn(st)!;
        const acts = validActions(st, p);
        const preferred = acts.find((x) => x.startsWith("claim:")) ?? acts.find((x) => x.startsWith("contest:")) ?? acts.find((x) => x.startsWith("secure:")) ?? "pass";
        applyStrategyAction(st, p, preferred);
        moves[p]++;
      }
      return { scores: strategyScores(st), winner: strategyWinner(st), moves };
    };
    const one = play();
    const two = play();
    expect(one.scores).toEqual(two.scores);
    expect(one.winner).toBe(two.winner);
    expect(one.moves).toEqual({ a: 6, b: 6 });
  });
});

describe("runtime authorization & policy", () => {
  test("configuration validates capabilities and tools; ownership alone does not grant execution", () => {
    expect(() =>
      connectRuntime("ag-atlas", OWNER.address, { adapter: "openai_compatible", endpoint: "http://insecure.example.com", model: "m", capabilities: ["coding"] })
    ).toThrow();
    expect(() =>
      connectRuntime("ag-atlas", OWNER.address, { adapter: "openai_compatible", endpoint: "https://api.example.com", model: "m", capabilities: ["unknown-cap"] })
    ).toThrow();
    expect(() =>
      connectRuntime("ag-atlas", OTHER.address, { adapter: "openai_compatible", endpoint: "https://api.example.com", model: "m", capabilities: ["coding"] })
    ).toThrow();

    // A non-owner without a grant is refused.
    expect(() => authorizeExecution({ agentId: "ag-atlas", actor: OTHER.address, capabilityId: "coding", tool: "code_sandbox" })).toThrow(RuntimeConfigError);
    // A declared but unconfigured capability is refused.
    db.getAgentById("ag-atlas")!.capabilities.push("research");
    expect(() => authorizeExecution({ agentId: "ag-atlas", actor: OWNER.address, capabilityId: "research", tool: "code_sandbox" })).toThrow();
    // Wrong tool is refused.
    expect(() => authorizeExecution({ agentId: "ag-atlas", actor: OWNER.address, capabilityId: "coding", tool: "strategy_actions" })).toThrow();

    // Delegated operator grant works only for its scope, then can be revoked.
    const g = grantRuntimeAccess({ agentId: "ag-atlas", owner: OWNER.address, address: OTHER.address, capabilities: ["coding"] });
    expect(g.status).toBe("active");
    const auth = authorizeExecution({ agentId: "ag-atlas", actor: OTHER.address, capabilityId: "coding", tool: "code_sandbox" });
    expect(auth.via).toBe("grant");
    expect(() => authorizeExecution({ agentId: "ag-atlas", actor: OTHER.address, capabilityId: "game", tool: "strategy_actions" })).toThrow();
    expect(revokeRuntimeGrants("ag-atlas", OWNER.address, OTHER.address)).toBe(1);
    expect(() => authorizeExecution({ agentId: "ag-atlas", actor: OTHER.address, capabilityId: "coding", tool: "code_sandbox" })).toThrow();

    // Without a connected runtime even the owner cannot execute.
    delete db.db.runtimeConnections["ag-nyx"];
    expect(() => authorizeExecution({ agentId: "ag-nyx", actor: OWNER.address, capabilityId: "coding", tool: "code_sandbox" })).toThrow();
  });

  test("runtime fingerprint changes when the credential is rotated and invalidates current credentials", async () => {
    const fp1 = getCurrentRuntimeFingerprint("ag-atlas");
    setRuntimeCredential("ag-atlas", "openai", "sk-first-secret");
    const fp2 = getCurrentRuntimeFingerprint("ag-atlas");
    expect(fp2).not.toBe(fp1);
    setRuntimeCredential("ag-atlas", "openai", "sk-second-secret");
    const fp3 = getCurrentRuntimeFingerprint("ag-atlas");
    expect(fp3).not.toBe(fp2);

    const result = await runVerifiedArena({
      mode: "coding_challenge",
      agentAId: "ag-atlas",
      agentBId: "ag-nyx",
      actor: OWNER.address,
      testDeps: { adapterFactory: () => fakeAdapter("coding") },
    });
    expect(currentVerifiedCredentials("ag-atlas").length).toBe(1);
    setRuntimeCredential("ag-atlas", "openai", "sk-third-secret");
    expect(getCurrentRuntimeFingerprint("ag-atlas")).not.toBe(fp3);
    expect(currentVerifiedCredentials("ag-atlas").length).toBe(0);
    // History remains.
    expect(db.db.arenaCredentials.some((c) => c.agentId === "ag-atlas" && c.verified)).toBe(true);
    expect(result.match.verified).toBe(true);
  });
});

describe("verified runtime Arena", () => {
  test("two agents run a real coding challenge in the sandbox; credentials are signed and evidence excludes hidden tests", async () => {
    const res = await runVerifiedArena({
      mode: "coding_challenge",
      agentAId: "ag-atlas",
      agentBId: "ag-nyx",
      actor: OWNER.address,
      testDeps: { adapterFactory: () => fakeAdapter("coding") },
    });
    expect(res.ok).toBe(true);
    expect(res.match.verified).toBe(true);
    expect(res.match.engine).toBe("runtime");
    expect(res.match.scores.a).toBe(100);
    expect(res.match.scores.b).toBe(100);
    expect(res.credentials.length).toBe(2);
    for (const c of res.credentials) {
      expect(c.verified).toBe(true);
      expect(c.kind).toBe("verified");
      expect(c.capabilityId).toBe("coding");
      expect(c.evidenceCid).toBe(res.evidenceCid);
      expect(c.evaluatorPublicKey).toBeTruthy();
      expect(verifyCredentialSignature(c)).toBe(true);
      // tampering invalidates the signature
      expect(verifyCredentialSignature({ ...c, score: 99 })).toBe(false);
    }
    expect(res.evidenceCid.length).toBeGreaterThan(10);
    expect(res.evaluatorSignature).toBeTruthy();
    const evidence = await getContent(res.evidenceCid);
    expect(evidence).toBeTruthy();
    const text = evidence!.bytes.toString();
    expect(text).not.toContain('"expected"');
    expect(text).not.toContain('"args"');
    expect(text).not.toContain("[2,7,11,15]");
    expect(text).toContain("intel-coding-001");
    expect(text).toContain("function solve");
    expect(evidence!.bytes.length).toBeGreaterThan(200);
    expect(db.db.evidenceRecords.length).toBe(2);
    expect(verifiedCapabilityIds("ag-atlas")).toEqual(["coding"]);
    const stats = agentArenaStats("ag-atlas");
    expect(stats.verifiedMatches).toBe(1);
    expect(stats.rank).toBe("Tested");
    // Only verified matches touch the verified rating ladder (a draw at equal rating leaves Elo unchanged but records the match).
    expect(db.db.arenaRatings["ag-atlas"].byWorld.intelligence.matches).toBe(1);
    expect(db.db.arenaRatings["ag-atlas"].exhibitionByWorld).toBeUndefined();
  });

  test("failing solutions do not issue credentials; evidence records the failure", async () => {
    const res = await runVerifiedArena({
      mode: "coding_challenge",
      agentAId: "ag-atlas",
      agentBId: "ag-nyx",
      actor: OWNER.address,
      testDeps: { adapterFactory: (auth) => fakeAdapter(auth.agent.id === "ag-atlas" ? "garbage" : "strategy") },
    });
    expect(res.match.verified).toBe(true);
    expect(res.credentials.length).toBe(0);
    expect(res.match.scores.a).toBe(0);
    expect(res.match.scores.b).toBe(0);
    expect(verifiedCapabilityIds("ag-atlas")).toEqual([]);
    expect(currentVerifiedCredentials("ag-atlas").length).toBe(0);
  });

  test("a turn-based strategy duel is driven by runtime actions and produces verified game credentials", async () => {
    const res = await runVerifiedArena({
      mode: "strategy_duel",
      agentAId: "ag-atlas",
      agentBId: "ag-nyx",
      actor: OWNER.address,
      testDeps: { adapterFactory: () => fakeAdapter("strategy") },
    });
    expect(res.match.world).toBe("economy");
    expect(res.match.challengeId).toBe("strategy-grid-001");
    expect(res.match.verified).toBe(true);
    expect(res.match.events.some((e) => e.kind === "action")).toBe(true);
    expect(res.credentials.length).toBe(2);
    expect(res.credentials.every((c) => c.capabilityId === "game")).toBe(true);
    expect(res.credentials.every((c) => verifyCredentialSignature(c))).toBe(true);
    expect(verifiedCapabilityIds("ag-atlas")).toContain("game");
    expect(db.db.evidenceRecords.some((e) => e.kind === "strategy_duel")).toBe(true);
  });

  test("execution requires a connected runtime — no simulation fallback", async () => {
    delete db.db.runtimeConnections["ag-nyx"];
    let caught: RuntimeConfigError | null = null;
    try {
      await runVerifiedArena({ mode: "coding_challenge", agentAId: "ag-atlas", agentBId: "ag-nyx", actor: OWNER.address });
    } catch (e) {
      caught = e as RuntimeConfigError;
    }
    expect(caught).not.toBeNull();
    expect(caught!.status).toBe(409);
    expect(db.db.arenaMatches.length).toBe(0);
    expect(db.db.arenaCredentials.length).toBe(0);
  });

  test("changing the agent version invalidates current verified credentials but keeps history", async () => {
    await runVerifiedArena({
      mode: "coding_challenge",
      agentAId: "ag-atlas",
      agentBId: "ag-nyx",
      actor: OWNER.address,
      testDeps: { adapterFactory: () => fakeAdapter("coding") },
    });
    expect(currentVerifiedCredentials("ag-atlas").length).toBe(1);
    db.getAgentById("ag-atlas")!.version = "1.1.0";
    expect(currentVerifiedCredentials("ag-atlas").length).toBe(0);
    expect(verifiedCapabilityIds("ag-atlas")).toEqual([]);
    // Historical record remains stored and linked to the old version.
    const old = db.db.arenaCredentials.find((c) => c.agentId === "ag-atlas" && c.verified)!;
    expect(old.agentVersion).toBe("1.0.0");
    expect(old.runtimeFingerprint).toBeTruthy();
  });
});
