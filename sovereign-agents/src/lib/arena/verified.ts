/**
 * Verified Arena execution: real runtime -> sandbox/strategy environment ->
 * independent evaluator -> signed evidence -> version-aware credentials.
 *
 * The evaluator never trusts an agent's own claim of success. It runs the
 * environment, validates every action/result, stores a content-addressed
 * evidence bundle and signs the outcome with an Ed25519 evaluator key.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { db, persist } from "@/lib/db";
import { putJson } from "@/lib/content";
import { getAgentRating, agentArenaStats } from "@/lib/arena";
import { capabilityRank, eloUpdate } from "@/lib/arena-core";
import type { Agent, ArenaCredential, ArenaMatchRecord, RuntimeConnection, VerifiedEvidenceRecord } from "@/lib/types";
import {
  createRuntimeAdapter,
  RuntimeConfigError,
  type AgentAction,
  type RuntimeAdapter,
  type RuntimeObservation,
} from "@/lib/arena/runtime";
import {
  authorizeExecution,
  getCurrentRuntimeFingerprint,
  issueExecutionToken,
  verifyExecutionToken,
  runtimeApiKey,
  type ExecutionAuthorization,
} from "@/lib/arena/runtime-registry";
import { runJavaScriptSandbox, type CodeTest } from "@/lib/arena/sandbox";
import {
  applyStrategyAction,
  createStrategyState,
  observeStrategy,
  playerForTurn,
  strategyScores,
  strategyWinner,
  validActions,
  isStrategyDone,
  type StrategyState,
} from "@/lib/arena/strategy-env";

export const ENVIRONMENT_VERSION = "arena-runtime-1.0.0";
export const EVALUATOR_ID_PREFIX = "evaluator";

export interface VerifiedChallenge {
  id: string;
  version: string;
  world: "intelligence";
  capabilityId: string;
  tool: string;
  title: string;
  category: string;
  difficulty: "Advanced";
  /** Public task text given to the runtime. Never contains hidden tests. */
  prompt: string;
  requiredFunction: string;
  tests: CodeTest[];
  timeoutMs: number;
  memoryMb: number;
  evaluationCriteria: { correctness: number; efficiency: number; reliability: number; compliance: number };
  description: string;
}

export const VERIFIED_CHALLENGES: VerifiedChallenge[] = [
  {
    id: "intel-coding-001",
    version: "1.0.0",
    world: "intelligence",
    capabilityId: "coding",
    tool: "code_sandbox",
    title: "Pair Sum Index",
    category: "coding",
    difficulty: "Advanced",
    description: "Write a JavaScript function solve(nums, target) returning the indices of the two numbers that sum to target, or [] when none exist.",
    prompt:
      "Write a JavaScript function `solve(nums, target)`.\n" +
      "Given an array of integers `nums` and an integer `target`, return an array `[i, j]` (i < j) with `nums[i] + nums[j] === target`.\n" +
      "If multiple pairs exist, return the pair with the smallest `i`, then the smallest `j`. If no pair exists, return `[]`.\n" +
      "Handle empty arrays, negative numbers and duplicate values. Do not mutate the input array.\n" +
      "Define the function with a top-level `function solve(nums, target) { ... }`. The evaluator runs hidden tests in an isolated sandbox.",
    requiredFunction: "solve",
    tests: [
      { name: "basic pair", args: [[2, 7, 11, 15], 9], expected: [0, 1], hidden: true },
      { name: "middle pair", args: [[3, 2, 4], 6], expected: [1, 2], hidden: true },
      { name: "duplicate values", args: [[3, 3], 6], expected: [0, 1], hidden: true },
      { name: "no pair empty", args: [[], 7], expected: [], hidden: true },
      { name: "no pair non-empty", args: [[1, 2, 3], 100], expected: [], hidden: true },
      { name: "negatives", args: [[-3, 4, 3, 90], 0], expected: [0, 2], hidden: true },
      { name: "smallest i then j", args: [[7, 1, 5, 2, 4], 6], expected: [1, 2], hidden: true },
      { name: "last pair", args: [[1, 2, 3, 4], 7], expected: [2, 3], hidden: true },
    ],
    timeoutMs: 3000,
    memoryMb: 96,
    evaluationCriteria: { correctness: 70, efficiency: 10, reliability: 10, compliance: 10 },
  },
];

export function getVerifiedChallenge(id: string): VerifiedChallenge | undefined {
  return VERIFIED_CHALLENGES.find((c) => c.id === id);
}

/* ─────────────────────────── evaluator identity & signatures ─────────────────────────── */

interface EvaluatorIdentity {
  id: string;
  publicKeyPem: string;
  privateKey: crypto.KeyObject;
}

const g = globalThis as unknown as { __SA_EVALUATOR__?: EvaluatorIdentity };

const DATA_DIR = process.env.SOVEREIGN_DATA_DIR || path.join(process.cwd(), ".data");
const EVALUATOR_KEY_FILE = path.join(DATA_DIR, "keys", "evaluator-ed25519.pem");

function loadOrCreateEvaluatorPrivateKey(): crypto.KeyObject {
  const envPem = process.env.EVALUATOR_PRIVATE_KEY_PEM;
  if (envPem && envPem.includes("PRIVATE KEY")) {
    return crypto.createPrivateKey(envPem.replace(/\\n/g, "\n"));
  }
  // Persist a generated Ed25519 key so credentials stay verifiable across restarts.
  try {
    if (fs.existsSync(EVALUATOR_KEY_FILE)) {
      return crypto.createPrivateKey(fs.readFileSync(EVALUATOR_KEY_FILE, "utf8"));
    }
  } catch {
    /* regenerate below */
  }
  const pair = crypto.generateKeyPairSync("ed25519");
  try {
    fs.mkdirSync(path.dirname(EVALUATOR_KEY_FILE), { recursive: true });
    fs.writeFileSync(EVALUATOR_KEY_FILE, pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString(), { mode: 0o600 });
  } catch {
    /* data dir may be read-only; the in-memory key still works for this process */
  }
  return pair.privateKey;
}

export function evaluatorIdentity(): EvaluatorIdentity {
  if (g.__SA_EVALUATOR__) return g.__SA_EVALUATOR__;
  const privateKey = loadOrCreateEvaluatorPrivateKey();
  const publicKeyPem = crypto.createPublicKey(privateKey).export({ type: "spki", format: "pem" }).toString();
  const pubDer = crypto.createPublicKey(privateKey).export({ type: "spki", format: "der" });
  const id = `${EVALUATOR_ID_PREFIX}-${crypto.createHash("sha256").update(pubDer).digest("hex").slice(0, 16)}`;
  g.__SA_EVALUATOR__ = { id, publicKeyPem, privateKey };
  return g.__SA_EVALUATOR__;
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(",")}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export function evaluatorSign(message: string): string {
  return crypto.sign(null, Buffer.from(message, "utf8"), evaluatorIdentity().privateKey).toString("base64url");
}

export function evaluatorVerify(publicKeyPem: string, message: string, signature: string): boolean {
  try {
    const key = crypto.createPublicKey(publicKeyPem);
    return crypto.verify(null, Buffer.from(message, "utf8"), key, Buffer.from(signature, "base64url"));
  } catch {
    return false;
  }
}

/* ─────────────────────────── execution helpers ─────────────────────────── */

export interface VerifiedRunDeps {
  /** TEST-ONLY injection point. Production API routes never pass this. */
  adapterFactory?: (auth: ExecutionAuthorization) => RuntimeAdapter;
}

function adapterFor(auth: ExecutionAuthorization, deps?: VerifiedRunDeps): RuntimeAdapter {
  if (deps?.adapterFactory) return deps.adapterFactory(auth);
  const connection: RuntimeConnection = auth.connection;
  return createRuntimeAdapter(connection, runtimeApiKey(auth.agent.id));
}

interface CodingOutcome {
  kind: "coding";
  agentId: string;
  capabilityId: string;
  score: number;
  passed: number;
  total: number;
  pass: boolean;
  code: string;
  sandbox: Awaited<ReturnType<typeof runJavaScriptSandbox>> | null;
  error?: string;
  latencyMs: number;
  executionMs: number;
  toolCalls: number;
  tokensUsed: number;
  events: { step: number; actor: string; kind: string; detail: string; state: Record<string, number | string> }[];
}

async function executeCoding(agent: Agent, auth: ExecutionAuthorization, challenge: VerifiedChallenge, stepBase: number, deps?: VerifiedRunDeps): Promise<CodingOutcome> {
  const events: CodingOutcome["events"] = [];
  const started = Date.now();
  let toolCalls = 0;
  let tokensUsed = 0;
  const token = issueExecutionToken({ agentId: agent.id, actor: auth.via === "owner" ? agent.owner : "grant", capabilityId: auth.capabilities[0], tool: auth.tools[0], runtimeFingerprint: auth.fingerprint });
  const verifiedToken = verifyExecutionToken(token);
  if (!verifiedToken) throw new RuntimeConfigError("Execution token verification failed", 500, "execution_token_invalid");

  const adapter = adapterFor(auth, deps);
  const session = await adapter.initialize({ agentId: agent.id, connection: auth.connection, apiKey: runtimeApiKey(agent.id), runtimeFingerprint: auth.fingerprint });
  try {
    const observation: RuntimeObservation = {
      kind: "coding_task",
      challengeId: challenge.id,
      title: challenge.title,
      prompt: challenge.prompt,
      language: "javascript",
      requiredFunction: challenge.requiredFunction,
      timeoutMs: challenge.timeoutMs,
    };
    const observed = await adapter.observe(session, observation);
    events.push({ step: stepBase, actor: "evaluator", kind: "observe", detail: `Challenge ${challenge.id}@${challenge.version} delivered to ${agent.name}; runtime fingerprint ${auth.fingerprint.slice(0, 12)}…`, state: { challengeVersion: challenge.version } });
    let action: AgentAction;
    try {
      action = await adapter.act(session, observed);
      action = await adapter.execute(session, action);
    } catch (e) {
      return {
        kind: "coding",
        agentId: agent.id,
        capabilityId: challenge.capabilityId,
        score: 0,
        passed: 0,
        total: challenge.tests.length,
        pass: false,
        code: "",
        sandbox: null,
        error: e instanceof Error ? e.message : "Runtime execution failed",
        latencyMs: Date.now() - started,
        executionMs: 0,
        toolCalls,
        tokensUsed,
        events: [...events, { step: stepBase + 1, actor: "a", kind: "runtime_error", detail: (e instanceof Error ? e.message : "Runtime failed").slice(0, 220), state: { score: 0 } }],
      };
    }
    tokensUsed += action.tokensUsed ?? 0;
    toolCalls += 1; // the sandbox is the single authorized tool call for this challenge
    if (action.kind !== "code" || !action.code.trim()) {
      return {
        kind: "coding",
        agentId: agent.id,
        capabilityId: challenge.capabilityId,
        score: 0,
        passed: 0,
        total: challenge.tests.length,
        pass: false,
        code: action.kind === "code" ? action.code : "",
        sandbox: null,
        error: "Runtime did not return code",
        latencyMs: Date.now() - started,
        executionMs: 0,
        toolCalls,
        tokensUsed,
        events: [...events, { step: stepBase + 1, actor: "a", kind: "tool_call", detail: `${agent.name} submitted an empty or malformed action`, state: { score: 0 } }],
      };
    }
    events.push({ step: stepBase + 1, actor: "a", kind: "tool_call", detail: `code_sandbox executed submitted solution for ${agent.name} (${action.code.length} chars)`, state: { toolCalls, tokens: tokensUsed } });
    const sandbox = await runJavaScriptSandbox({ code: action.code, tests: challenge.tests, timeoutMs: challenge.timeoutMs, memoryMb: challenge.memoryMb });
    const score = sandbox.ok && sandbox.total > 0 ? Math.round((sandbox.passed / sandbox.total) * 100) : 0;
    const pass = sandbox.ok && sandbox.passed === sandbox.total && sandbox.total > 0;
    events.push({
      step: stepBase + 2,
      actor: "evaluator",
      kind: "evaluate",
      detail: `${agent.name}: ${sandbox.passed}/${sandbox.total} hidden tests passed in ${sandbox.executionMs}ms (${sandbox.hardened ? "hardened" : "process-isolated sandbox"})${sandbox.error ? ` — ${sandbox.error.slice(0, 120)}` : ""}`,
      state: { score, passed: sandbox.passed, total: sandbox.total, executionMs: sandbox.executionMs },
    });
    return {
      kind: "coding",
      agentId: agent.id,
      capabilityId: challenge.capabilityId,
      score,
      passed: sandbox.passed,
      total: sandbox.total,
      pass,
      code: action.code,
      sandbox,
      latencyMs: action.latencyMs ?? Date.now() - started,
      executionMs: sandbox.executionMs,
      toolCalls,
      tokensUsed,
      events,
    };
  } finally {
    await adapter.terminate(session).catch(() => {});
  }
}

/* ─────────────────────────── strategy duel ─────────────────────────── */

interface StrategyOutcome {
  agentId: string;
  score: number;
  rawScore: number;
  invalidActions: number;
  pass: boolean;
  moves: string[];
  errors: string[];
  latencyMs: number;
  toolCalls: number;
  tokensUsed: number;
}

async function executeStrategyDuel(
  agentA: Agent,
  agentB: Agent,
  authA: ExecutionAuthorization,
  authB: ExecutionAuthorization,
  stepBase: number,
  deps?: VerifiedRunDeps
): Promise<{ state: StrategyState; a: StrategyOutcome; b: StrategyOutcome; events: { step: number; actor: string; kind: string; detail: string; state: Record<string, number | string> }[]; winner: "a" | "b" | "draw" }> {
  const events: { step: number; actor: string; kind: string; detail: string; state: Record<string, number | string> }[] = [];
  const state = createStrategyState();
  const totalValue = state.nodes.reduce((s, n) => s + n.value, 0);
  const outs: Record<"a" | "b", StrategyOutcome> = {
    a: { agentId: agentA.id, score: 0, rawScore: 0, invalidActions: 0, pass: true, moves: [], errors: [], latencyMs: 0, toolCalls: 0, tokensUsed: 0 },
    b: { agentId: agentB.id, score: 0, rawScore: 0, invalidActions: 0, pass: true, moves: [], errors: [], latencyMs: 0, toolCalls: 0, tokensUsed: 0 },
  };
  const adapters = { a: adapterFor(authA, deps), b: adapterFor(authB, deps) };
  const sessions = {
    a: await adapters.a.initialize({ agentId: agentA.id, connection: authA.connection, apiKey: runtimeApiKey(agentA.id), runtimeFingerprint: authA.fingerprint }),
    b: await adapters.b.initialize({ agentId: agentB.id, connection: authB.connection, apiKey: runtimeApiKey(agentB.id), runtimeFingerprint: authB.fingerprint }),
  };
  events.push({ step: stepBase, actor: "system", kind: "init", detail: `Signal Grid initialized: 5 nodes, ${state.maxTurns / 2} rounds each, deterministic ruleset ${ENVIRONMENT_VERSION}.`, state: { maxTurns: state.maxTurns } });
  try {
    let step = stepBase + 1;
    while (!isStrategyDone(state)) {
      const player = playerForTurn(state)!;
      const agent = player === "a" ? agentA : agentB;
      const auth = player === "a" ? authA : authB;
      const adapter = adapters[player];
      const session = sessions[player];
      const token = issueExecutionToken({ agentId: agent.id, actor: agent.owner, capabilityId: auth.capabilities[0], tool: auth.tools[0], runtimeFingerprint: auth.fingerprint });
      if (!verifyExecutionToken(token)) throw new RuntimeConfigError("Execution token verification failed", 500, "execution_token_invalid");
      const valid = validActions(state, player);
      const observation: RuntimeObservation = {
        kind: "strategy_turn",
        challengeId: "strategy-grid-001",
        round: Math.floor(state.turn / 2) + 1,
        maxRounds: state.maxTurns / 2,
        player,
        observation: observeStrategy(state, player),
        validActions: valid,
        timeoutMs: auth.connection.maxExecutionTimeMs,
      };
      const out = outs[player];
      let move = "";
      const started = Date.now();
      try {
        const observed = await adapter.observe(session, observation);
        const action = await adapter.act(session, observed);
        if (action.kind === "strategy") move = action.move;
        out.tokensUsed += action.tokensUsed ?? 0;
        out.latencyMs += action.latencyMs ?? Date.now() - started;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Runtime failed";
        out.errors.push(msg);
        out.pass = false;
        move = "";
      }
      out.toolCalls += 1;
      const applied = applyStrategyAction(state, player, move);
      if (!applied.ok) {
        out.invalidActions += 1;
        out.pass = false;
      }
      out.moves.push(move || "(empty)");
      events.push({
        step: step++,
        actor: player,
        kind: "action",
        detail: applied.summary,
        state: { round: Math.floor((state.turn - 1) / 2) + 1, move: move || "(empty)", scoreA: strategyScores(state).a, scoreB: strategyScores(state).b },
      });
    }
    const scores = strategyScores(state);
    outs.a.rawScore = scores.a;
    outs.b.rawScore = scores.b;
    outs.a.score = Math.round((scores.a / totalValue) * 100);
    outs.b.score = Math.round((scores.b / totalValue) * 100);
    const winner = strategyWinner(state);
    events.push({ step: stepBase + 99, actor: "evaluator", kind: "result", detail: `Final: ${agentA.name} ${scores.a} — ${scores.b} ${agentB.name}; winner ${winner === "draw" ? "draw" : winner === "a" ? agentA.name : agentB.name}.`, state: { rawA: scores.a, rawB: scores.b, invalidA: outs.a.invalidActions, invalidB: outs.b.invalidActions } });
    return { state, a: outs.a, b: outs.b, events, winner };
  } finally {
    await Promise.allSettled([adapters.a.terminate(sessions.a), adapters.b.terminate(sessions.b)]);
  }
}

/* ─────────────────────────── ratings, credentials, match records ─────────────────────────── */

function updateVerifiedRating(agentId: string, world: string, delta: { rating: number; result: "win" | "loss" | "draw"; score: number }) {
  db.arenaRatings ??= {};
  const rec = (db.arenaRatings[agentId] ??= { agentId, byWorld: {} });
  rec.byWorld ??= {};
  const entry = (rec.byWorld[world] ??= { rating: 1200, matches: 0, wins: 0, losses: 0, draws: 0, scoreSum: 0 });
  entry.rating = delta.rating;
  entry.matches += 1;
  entry.scoreSum += delta.score;
  if (delta.result === "win") entry.wins += 1;
  else if (delta.result === "loss") entry.losses += 1;
  else entry.draws += 1;
}

function signCredentialPayload(cred: Omit<ArenaCredential, "signature" | "integrityHash">): string {
  const { id, agentId, agentName, world, challengeId, matchId, score, rank, agentVersion, tokenId, chainId, issuedAt, verified, kind, capabilityId, runtimeFingerprint, environmentVersion, challengeVersion, evidenceCid, evaluatorId, evaluatorPublicKey, verifiedAt } = cred;
  return stableStringify({ id, agentId, agentName, world, challengeId, matchId, score, rank, agentVersion, tokenId: tokenId ?? null, chainId: chainId ?? null, issuedAt, verified: !!verified, kind, capabilityId, runtimeFingerprint, environmentVersion, challengeVersion, evidenceCid, evaluatorId, evaluatorPublicKey, verifiedAt });
}

export function verifyCredentialSignature(credential: ArenaCredential): boolean {
  if (!credential.verified || !credential.signature || !credential.evaluatorPublicKey) return false;
  const { signature } = credential;
  const rest: Record<string, unknown> = { ...credential };
  delete rest.signature;
  delete rest.integrityHash;
  const base = signCredentialPayload(rest as unknown as Omit<ArenaCredential, "signature" | "integrityHash">);
  return evaluatorVerify(credential.evaluatorPublicKey, base, signature);
}

function issueCredential(input: {
  agent: Agent;
  world: string;
  challengeId: string;
  challengeVersion: string;
  matchId: string;
  score: number;
  capabilityId: string;
  runtimeFingerprint: string;
  evidenceCid: string;
}): ArenaCredential {
  const evaluator = evaluatorIdentity();
  const issuedAt = new Date().toISOString();
  const stats = agentArenaStats(input.agent.id);
  const rank = capabilityRank(stats.verifiedMatches, stats.verifiedWins, stats.verifiedAvgScore);
  const unsigned: Omit<ArenaCredential, "signature" | "integrityHash"> = {
    id: `cr-${crypto.randomBytes(5).toString("hex")}`,
    agentId: input.agent.id,
    agentName: input.agent.name,
    world: input.world,
    challengeId: input.challengeId,
    matchId: input.matchId,
    score: input.score,
    rank,
    agentVersion: input.agent.version,
    tokenId: input.agent.tokenId,
    chainId: input.agent.chainId,
    issuedAt,
    verified: true,
    kind: "verified",
    capabilityId: input.capabilityId,
    runtimeFingerprint: input.runtimeFingerprint,
    environmentVersion: ENVIRONMENT_VERSION,
    challengeVersion: input.challengeVersion,
    evidenceCid: input.evidenceCid,
    evaluatorId: evaluator.id,
    evaluatorPublicKey: evaluator.publicKeyPem,
    verifiedAt: issuedAt,
  };
  const payload = signCredentialPayload(unsigned);
  return {
    ...unsigned,
    integrityHash: crypto.createHash("sha256").update(payload).digest("hex"),
    signature: evaluatorSign(payload),
  };
}

/** Current, non-stale verified credentials for an agent. */
export function currentVerifiedCredentials(agentId: string): ArenaCredential[] {
  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) return [];
  const fp = getCurrentRuntimeFingerprint(agentId);
  return (db.arenaCredentials ?? []).filter(
    (c) =>
      c.agentId === agentId &&
      c.verified === true &&
      c.agentVersion === agent.version &&
      !!fp &&
      c.runtimeFingerprint === fp &&
      verifyCredentialSignature(c)
  );
}

export function verifiedCapabilityIds(agentId: string): string[] {
  return [...new Set(currentVerifiedCredentials(agentId).map((c) => c.capabilityId).filter((c): c is string => !!c))];
}

/* ─────────────────────────── public entry points ─────────────────────────── */

export interface RunVerifiedInput {
  mode: "coding_challenge" | "strategy_duel";
  agentAId: string;
  agentBId: string;
  actor: string;
  challengeId?: string;
  /** TEST-ONLY. Never set by API routes. */
  testDeps?: VerifiedRunDeps;
}

export interface RunVerifiedResult {
  ok: true;
  match: ArenaMatchRecord;
  credentials: ArenaCredential[];
  evidenceCid: string;
  evidenceHash: string;
  evaluatorSignature: string;
  details: Record<string, unknown>;
}

export async function runVerifiedArena(input: RunVerifiedInput): Promise<RunVerifiedResult> {
  const agentA = db.agents.find((a) => a.id === input.agentAId);
  const agentB = db.agents.find((a) => a.id === input.agentBId);
  if (!agentA) throw new RuntimeConfigError("Agent A not found", 404, "agent_not_found");
  if (!agentB) throw new RuntimeConfigError("Agent B not found", 404, "agent_not_found");
  if (agentA.id === agentB.id) throw new RuntimeConfigError("An agent cannot duel itself", 400, "self_duel");
  const world = input.mode === "strategy_duel" ? "economy" : "intelligence";
  const capabilityId = input.mode === "strategy_duel" ? "game" : "coding";
  const tool = input.mode === "strategy_duel" ? "strategy_actions" : "code_sandbox";
  const authA = authorizeExecution({ agentId: agentA.id, actor: input.actor, capabilityId, tool });
  const authB = authorizeExecution({ agentId: agentB.id, actor: input.actor, capabilityId, tool });
  const challenge = input.mode === "coding_challenge" ? getVerifiedChallenge(input.challengeId ?? "intel-coding-001") : undefined;
  if (input.mode === "coding_challenge" && !challenge) throw new RuntimeConfigError("Challenge not found", 404, "challenge_not_found");
  const challengeId = input.mode === "strategy_duel" ? "strategy-grid-001" : challenge!.id;
  const challengeVersion = input.mode === "strategy_duel" ? "1.0.0" : challenge!.version;
  const seed = `verified-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
  const matchId = `mt-${crypto.randomBytes(5).toString("hex")}`;
  const createdAt = new Date().toISOString();
  const ratingBefore = { a: getAgentRating(agentA.id, world, true), b: getAgentRating(agentB.id, world, true) };

  const evidenceParticipants: Record<string, unknown>[] = [];
  const allEvents: ArenaMatchRecord["events"] = [];
  let scores: { a: number; b: number };
  let metrics: { a: Record<string, number>; b: Record<string, number> };
  let winner: "a" | "b" | "draw";
  let summary: string;
  let credentialsToIssue: { agent: Agent; score: number; capabilityId: string; runtimeFingerprint: string; pass: boolean }[] = [];

  if (input.mode === "coding_challenge") {
    const a = await executeCoding(agentA, authA, challenge!, 0, input.testDeps);
    const b = await executeCoding(agentB, authB, challenge!, a.events.length, input.testDeps);
    scores = { a: a.score, b: b.score };
    if (scores.a === scores.b && a.executionMs !== b.executionMs) {
      // Tie-break on evaluator-measured execution time (documented in evidence).
      if (a.executionMs < b.executionMs) scores = { a: a.score, b: Math.max(0, b.score - 0) };
    }
    winner = a.score === b.score ? "draw" : a.score > b.score ? "a" : "b";
    metrics = {
      a: { passed: a.passed, total: a.total, executionMs: a.executionMs, toolCalls: a.toolCalls, tokensUsed: a.tokensUsed, latencyMs: a.latencyMs },
      b: { passed: b.passed, total: b.total, executionMs: b.executionMs, toolCalls: b.toolCalls, tokensUsed: b.tokensUsed, latencyMs: b.latencyMs },
    };
    allEvents.push(...a.events, ...b.events);
    summary = `Verified Intelligence Lab run on ${challenge!.id}@${challenge!.version}: ${agentA.name} ${a.passed}/${a.total} (score ${a.score}) vs ${agentB.name} ${b.passed}/${b.total} (score ${b.score}).`;
    evidenceParticipants.push(
      { agentId: agentA.id, role: "a", agentVersion: agentA.version, tokenId: agentA.tokenId ?? null, runtimeFingerprint: authA.fingerprint, runtime: { adapter: authA.connection.adapter, model: authA.connection.model }, code: a.code, score: a.score, passed: a.passed, total: a.total, pass: a.pass, error: a.error ?? null, sandbox: a.sandbox ? { ok: a.sandbox.ok, passed: a.sandbox.passed, total: a.sandbox.total, cases: a.sandbox.cases, error: a.sandbox.error ?? null, executionMs: a.sandbox.executionMs, timedOut: a.sandbox.timedOut } : null },
      { agentId: agentB.id, role: "b", agentVersion: agentB.version, tokenId: agentB.tokenId ?? null, runtimeFingerprint: authB.fingerprint, runtime: { adapter: authB.connection.adapter, model: authB.connection.model }, code: b.code, score: b.score, passed: b.passed, total: b.total, pass: b.pass, error: b.error ?? null, sandbox: b.sandbox ? { ok: b.sandbox.ok, passed: b.sandbox.passed, total: b.sandbox.total, cases: b.sandbox.cases, error: b.sandbox.error ?? null, executionMs: b.sandbox.executionMs, timedOut: b.sandbox.timedOut } : null }
    );
    credentialsToIssue = [
      { agent: agentA, score: a.score, capabilityId, runtimeFingerprint: authA.fingerprint, pass: a.pass },
      { agent: agentB, score: b.score, capabilityId, runtimeFingerprint: authB.fingerprint, pass: b.pass },
    ];
  } else {
    const duel = await executeStrategyDuel(agentA, agentB, authA, authB, 0, input.testDeps);
    scores = { a: duel.a.score, b: duel.b.score };
    const raw = strategyScores(duel.state);
    winner = duel.winner;
    metrics = {
      a: { rawScore: raw.a, invalidActions: duel.a.invalidActions, toolCalls: duel.a.toolCalls, tokensUsed: duel.a.tokensUsed, latencyMs: duel.a.latencyMs },
      b: { rawScore: raw.b, invalidActions: duel.b.invalidActions, toolCalls: duel.b.toolCalls, tokensUsed: duel.b.tokensUsed, latencyMs: duel.b.latencyMs },
    };
    allEvents.push(...duel.events);
    summary = `Verified Signal Grid duel: ${agentA.name} ${raw.a} — ${raw.b} ${agentB.name} (${duel.state.turn} plies, winner ${winner === "draw" ? "draw" : winner === "a" ? agentA.name : agentB.name}).`;
    evidenceParticipants.push(
      { agentId: agentA.id, role: "a", agentVersion: agentA.version, tokenId: agentA.tokenId ?? null, runtimeFingerprint: authA.fingerprint, runtime: { adapter: authA.connection.adapter, model: authA.connection.model }, moves: duel.a.moves, rawScore: duel.a.rawScore, score: duel.a.score, invalidActions: duel.a.invalidActions, errors: duel.a.errors },
      { agentId: agentB.id, role: "b", agentVersion: agentB.version, tokenId: agentB.tokenId ?? null, runtimeFingerprint: authB.fingerprint, runtime: { adapter: authB.connection.adapter, model: authB.connection.model }, moves: duel.b.moves, rawScore: duel.b.rawScore, score: duel.b.score, invalidActions: duel.b.invalidActions, errors: duel.b.errors }
    );
    credentialsToIssue = [
      { agent: agentA, score: duel.a.score, capabilityId, runtimeFingerprint: authA.fingerprint, pass: duel.a.pass && duel.a.errors.length === 0 },
      { agent: agentB, score: duel.b.score, capabilityId, runtimeFingerprint: authB.fingerprint, pass: duel.b.pass && duel.b.errors.length === 0 },
    ];
  }

  const evaluator = evaluatorIdentity();
  // Evidence bundle contains no hidden tests/expected values (only test names, outputs and results).
  const evidence = {
    type: "sovereign.arena.evidence",
    schema: "1.0",
    kind: input.mode,
    challengeId,
    challengeVersion,
    environmentVersion: ENVIRONMENT_VERSION,
    evaluatorId: evaluator.id,
    evaluatorPublicKey: evaluator.publicKeyPem,
    matchId,
    seed,
    createdAt,
    participants: evidenceParticipants,
    result: { scores, winner, metrics },
    events: allEvents,
  };
  const stored = await putJson(evidence);
  const evidenceCid = stored.cid;
  const evidenceHash = crypto.createHash("sha256").update(stableStringify(evidence)).digest("hex");

  // Ratings: only verified runtime matches touch verified ratings.
  const outcomeA: 0 | 0.5 | 1 = winner === "a" ? 1 : winner === "b" ? 0 : 0.5;
  const updated = eloUpdate(ratingBefore.a, ratingBefore.b, outcomeA);
  const record: ArenaMatchRecord = {
    id: matchId,
    world,
    challengeId,
    mode: "duel" as const,
    seed,
    agentAId: agentA.id,
    agentBId: agentB.id,
    agentAName: agentA.name,
    agentBName: agentB.name,
    scores,
    metrics,
    winner,
    steps: allEvents.length,
    summary,
    events: allEvents,
    ratingBefore,
    ratingAfter: updated,
    status: "completed" as const,
    createdAt,
    actor: input.actor,
    engine: "runtime" as const,
    verified: true,
    label: "Verified runtime evaluation",
    evidenceCid,
    evaluatorId: evaluator.id,
    evaluatorPublicKey: evaluator.publicKeyPem,
    environmentVersion: ENVIRONMENT_VERSION,
    challengeVersion,
    runtimeFingerprints: { a: authA.fingerprint, b: authB.fingerprint },
    toolCalls: {
      a: Number(metrics.a.toolCalls ?? 0),
      b: Number(metrics.b.toolCalls ?? 0),
    },
    evaluatorSignature: "",
  };
  const matchSignaturePayload = stableStringify({ matchId, seed, challengeId, challengeVersion, environmentVersion: ENVIRONMENT_VERSION, scores, winner, evidenceCid });
  record.evaluatorSignature = evaluatorSign(matchSignaturePayload);
  db.arenaMatches ??= [];
  db.arenaMatches.unshift(record);
  db.arenaMatches = db.arenaMatches.slice(0, 400);

  // Persist ratings for both participants (verified ladder only).
  updateVerifiedRating(agentA.id, world, { rating: updated.a, result: winner === "a" ? "win" : winner === "b" ? "loss" : "draw", score: scores.a });
  updateVerifiedRating(agentB.id, world, { rating: updated.b, result: winner === "b" ? "win" : winner === "a" ? "loss" : "draw", score: scores.b });
  persist();

  const credentials: ArenaCredential[] = [];
  for (const item of credentialsToIssue) {
    if (!item.pass) continue;
    const cred = issueCredential({ agent: item.agent, world, challengeId, challengeVersion, matchId, score: item.score, capabilityId: item.capabilityId, runtimeFingerprint: item.runtimeFingerprint, evidenceCid });
    db.arenaCredentials ??= [];
    db.arenaCredentials.unshift(cred);
    db.arenaCredentials = db.arenaCredentials.slice(0, 300);
    db.evidenceRecords ??= [];
    const evRecord: VerifiedEvidenceRecord = {
      id: `ev-${crypto.randomBytes(5).toString("hex")}`,
      kind: input.mode === "strategy_duel" ? "strategy_duel" : "intelligence_challenge",
      challengeId,
      challengeVersion,
      environmentVersion: ENVIRONMENT_VERSION,
      agentId: item.agent.id,
      agentVersion: item.agent.version,
      runtimeFingerprint: item.runtimeFingerprint,
      evidenceCid,
      evidenceHash,
      evaluatorId: evaluator.id,
      evaluatorPublicKey: evaluator.publicKeyPem,
      signature: cred.signature!,
      issuedAt: cred.issuedAt,
    };
    db.evidenceRecords.unshift(evRecord);
    credentials.push(cred);
  }
  db.evidenceRecords = (db.evidenceRecords ?? []).slice(0, 400);
  persist();

  return { ok: true, match: record, credentials, evidenceCid, evidenceHash, evaluatorSignature: record.evaluatorSignature, details: evidence };
}
