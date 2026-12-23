/**
 * Arena server layer: runs matches with the deterministic engine, persists
 * results, updates per-world Elo ratings, issues performance credentials and
 * runs knockout tournaments.
 *
 * Every record is derived from an actual simulation run — no match is
 * pre-recorded and no rating is fabricated.
 */
import crypto from "crypto";
import { db, persist } from "@/lib/db";
import type { Agent, ArenaMatchRecord } from "@/lib/types";
import {
  ARENA_CHALLENGES,
  ARENA_WORLDS,
  agentPower,
  capabilityRank,
  eloUpdate,
  leagueForRating,
  simulate,
  worldById,
  type ArenaAgent,
  type ArenaChallenge,
  type ArenaWorld,
  type SimOutcome,
} from "@/lib/arena-core";

export function agentToArenaAgent(a: Agent): ArenaAgent {
  return {
    id: a.id,
    name: a.name,
    formType: a.form.type,
    primary: a.form.primary,
    secondary: a.form.secondary,
    stats: a.stats,
    capabilities: a.capabilities,
    version: a.version,
    rarity: a.rarity,
    genesisTier: a.genesisTier,
    tokenId: a.tokenId,
  };
}

const DEFAULT_RATING = 1200;

export function getAgentRating(agentId: string, world: string, verified = false): number {
  const rec = db.arenaRatings?.[agentId];
  if (verified) return rec?.byWorld?.[world]?.rating ?? DEFAULT_RATING;
  return rec?.exhibitionByWorld?.[world]?.rating ?? DEFAULT_RATING;
}

export function agentArenaStats(agentId: string) {
  const matches = (db.arenaMatches ?? []).filter((m) => m.agentAId === agentId || m.agentBId === agentId);
  const verifiedMatchesList = matches.filter((m) => m.verified === true && m.engine === "runtime");
  let wins = 0;
  let losses = 0;
  let draws = 0;
  let scoreSum = 0;
  let verifiedWins = 0;
  let verifiedLosses = 0;
  let verifiedDraws = 0;
  let verifiedScoreSum = 0;
  for (const m of matches) {
    const isA = m.agentAId === agentId;
    const my = isA ? m.scores.a : m.scores.b;
    const other = isA ? m.scores.b : m.scores.a;
    scoreSum += my;
    const isVerified = m.verified === true && m.engine === "runtime";
    if (isVerified) verifiedScoreSum += my;
    if (my === other) {
      draws++;
      if (isVerified) verifiedDraws++;
    } else if (my > other) {
      wins++;
      if (isVerified) verifiedWins++;
    } else {
      losses++;
      if (isVerified) verifiedLosses++;
    }
  }
  const avgScore = matches.length ? Math.round((scoreSum / matches.length) * 10) / 10 : 0;
  const verifiedAvgScore = verifiedMatchesList.length ? Math.round((verifiedScoreSum / verifiedMatchesList.length) * 10) / 10 : 0;
  const worldBreakdown: Record<string, { matches: number; wins: number; avg: number; rating: number; verifiedMatches: number }> = {};
  for (const w of ARENA_WORLDS) {
    const list = matches.filter((m) => m.world === w.id);
    if (list.length === 0) continue;
    let ww = 0;
    let sum = 0;
    let verifiedCount = 0;
    for (const m of list) {
      const isA = m.agentAId === agentId;
      const my = isA ? m.scores.a : m.scores.b;
      sum += my;
      if (my > (isA ? m.scores.b : m.scores.a)) ww++;
      if (m.verified === true && m.engine === "runtime") verifiedCount++;
    }
    worldBreakdown[w.id] = {
      matches: list.length,
      wins: ww,
      avg: Math.round((sum / list.length) * 10) / 10,
      rating: verifiedCount > 0 ? getAgentRating(agentId, w.id, true) : getAgentRating(agentId, w.id, false),
      verifiedMatches: verifiedCount,
    };
  }
  return {
    matches: matches.length,
    verifiedMatches: verifiedMatchesList.length,
    exhibitionMatches: matches.length - verifiedMatchesList.length,
    wins,
    losses,
    draws,
    verifiedWins,
    verifiedLosses,
    verifiedDraws,
    avgScore,
    verifiedAvgScore,
    winRate: matches.length ? Math.round((wins / matches.length) * 100) : 0,
    /** Capability rank is derived ONLY from verified runtime matches. */
    rank: capabilityRank(verifiedMatchesList.length, verifiedWins, verifiedAvgScore),
    worldBreakdown,
  };
}

function updateRating(
  agentId: string,
  world: string,
  delta: { rating: number; result: "win" | "loss" | "draw"; score: number },
  verified = false
) {
  db.arenaRatings ??= {};
  const rec = (db.arenaRatings[agentId] ??= { agentId, byWorld: {} });
  const bucket = verified ? (rec.byWorld ??= {}) : ((rec.exhibitionByWorld ??= {}));
  const entry = (bucket[world] ??= { rating: DEFAULT_RATING, matches: 0, wins: 0, losses: 0, draws: 0, scoreSum: 0 });
  entry.rating = delta.rating;
  entry.matches += 1;
  entry.scoreSum += delta.score;
  if (delta.result === "win") entry.wins += 1;
  else if (delta.result === "loss") entry.losses += 1;
  else entry.draws += 1;
}

export interface RunMatchInput {
  agentAId: string;
  agentBId?: string | null;
  worldId: string;
  challengeId?: string;
  seed?: string;
  mode?: "duel" | "practice" | "tournament";
  actor: string;
}

export interface RunMatchResult {
  ok: boolean;
  error?: string;
  status?: number;
  match?: ArenaMatchRecord;
  outcome?: SimOutcome;
  challenge?: ArenaChallenge;
  world?: ArenaWorld;
}

/**
 * Run a simulation match between two agents (or a practice run against an
 * evaluator sparring profile when no opponent is supplied).
 */
export function runMatch(input: RunMatchInput): RunMatchResult {
  const world = worldById(input.worldId);
  if (!world) return { ok: false, status: 404, error: "Unknown Arena world" };
  const agentA = db.agents.find((a) => a.id === input.agentAId);
  if (!agentA) return { ok: false, status: 404, error: "Agent A not found" };
  if (agentA.status === "draft") return { ok: false, status: 409, error: "Mint the agent before entering the Arena" };

  const challenge: ArenaChallenge | undefined = input.challengeId
    ? ARENA_CHALLENGES.find((c) => c.id === input.challengeId)
    : ARENA_CHALLENGES.find((c) => c.world === world.id);
  if (input.challengeId && !challenge) return { ok: false, status: 404, error: "Challenge not found" };
  if (challenge && challenge.world !== world.id) return { ok: false, status: 400, error: "Challenge does not belong to this world" };

  let agentB: Agent | null = null;
  if (input.agentBId) {
    agentB = db.agents.find((a) => a.id === input.agentBId) ?? null;
    if (!agentB) return { ok: false, status: 404, error: "Agent B not found" };
    if (agentB.status === "draft") return { ok: false, status: 409, error: "Opponent agent is still a draft" };
    if (agentB.id === agentA.id) return { ok: false, status: 400, error: "An agent cannot duel itself" };
  }

  const seed =
    typeof input.seed === "string" && input.seed.trim()
      ? input.seed.trim().slice(0, 64)
      : `sa-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const mode = input.mode ?? (agentB ? "duel" : "practice");

  const a = agentToArenaAgent(agentA);
  // Practice opponent: a deterministic sparring profile derived from the world.
  const b: ArenaAgent = agentB
    ? agentToArenaAgent(agentB)
    : {
        id: `sparring-${world.id}`,
        name: `${world.name} Sparring Frame`,
        formType: "sentinel",
        primary: world.color,
        secondary: world.accent,
        stats: { autonomy: 62, reasoning: 62, creativity: 60, interaction: 60, reliability: 64 },
        capabilities: world.capabilityAffinity.slice(0, 2),
        version: "1.0.0",
      };

  const outcome = simulate({ world, a, b, seed, mode });
  // Exhibition simulations use their own rating ladder and never count as verified.
  const ratingBefore = { a: getAgentRating(a.id, world.id, false), b: getAgentRating(b.id, world.id, false) };
  const outcomeA: 0 | 0.5 | 1 = outcome.winner === "a" ? 1 : outcome.winner === "b" ? 0 : 0.5;
  const updated = eloUpdate(ratingBefore.a, ratingBefore.b, outcomeA);

  const matchId = `mt-${crypto.randomBytes(5).toString("hex")}`;
  const record = {
    id: matchId,
    world: world.id,
    challengeId: challenge?.id ?? `open-${world.id}`,
    mode,
    seed,
    agentAId: a.id,
    agentBId: agentB?.id ?? null,
    agentAName: a.name,
    agentBName: b.name,
    scores: outcome.scores,
    metrics: outcome.metrics,
    winner: outcome.winner,
    steps: outcome.steps,
    summary: outcome.summary,
    events: outcome.events,
    ratingBefore,
    ratingAfter: updated,
    status: "completed" as const,
    createdAt: new Date().toISOString(),
    actor: input.actor,
    engine: "simulation" as const,
    verified: false,
    label: "Exhibition (simulated)",
  };
  db.arenaMatches ??= [];
  db.arenaMatches.unshift(record);
  db.arenaMatches = db.arenaMatches.slice(0, 400);

  // Simulated exhibition matches update only the exhibition ladder.
  updateRating(a.id, world.id, {
    rating: updated.a,
    result: outcome.winner === "a" ? "win" : outcome.winner === "b" ? "loss" : "draw",
    score: outcome.scores.a,
  }, false);
  if (agentB) {
    updateRating(agentB.id, world.id, {
      rating: updated.b,
      result: outcome.winner === "b" ? "win" : outcome.winner === "a" ? "loss" : "draw",
      score: outcome.scores.b,
    }, false);
  }

  // Exhibition results are recorded for history, explicitly NOT verified credentials.
  const myStats = agentArenaStats(a.id);
  const credential = {
    id: `cr-${crypto.randomBytes(4).toString("hex")}`,
    agentId: a.id,
    agentName: a.name,
    world: world.id,
    challengeId: record.challengeId,
    matchId,
    score: outcome.scores.a,
    rank: myStats.rank,
    agentVersion: agentA.version,
    tokenId: agentA.tokenId,
    chainId: agentA.chainId,
    issuedAt: new Date().toISOString(),
    verified: false,
    kind: "exhibition" as const,
    integrityHash: crypto
      .createHash("sha256")
      .update(JSON.stringify({ matchId, agentId: a.id, score: outcome.scores.a, world: world.id, seed }))
      .digest("hex"),
  };
  db.arenaCredentials ??= [];
  db.arenaCredentials.unshift(credential);
  db.arenaCredentials = db.arenaCredentials.slice(0, 300);

  persist();
  return { ok: true, match: record, outcome, challenge, world };
}

export function getMatch(id: string) {
  return (db.arenaMatches ?? []).find((m) => m.id === id);
}

export function leaderboard(worldId?: string) {
  const allMatches = db.arenaMatches ?? [];
  // A verified leaderboard never mixes in simulated exhibition results. When a
  // world has no verified results at all, the legacy exhibition ladder is
  // returned explicitly flagged `exhibitionOnly: true`.
  const hasVerified = allMatches.some((m) => m.verified === true && m.engine === "runtime" && (!worldId || m.world === worldId));
  const map = new Map<string, { agentId: string; name: string; rating: number; matches: number; wins: number; avg: number; verified: boolean; exhibitionOnly: boolean }>();
  for (const a of db.agents) {
    const list = allMatches.filter((m) => (m.agentAId === a.id || m.agentBId === a.id) && (!worldId || m.world === worldId));
    const selected = list.filter((m) => (hasVerified ? m.verified === true && m.engine === "runtime" : !(m.verified === true && m.engine === "runtime")));
    if (selected.length === 0) continue;
    const worldIds = [...new Set(selected.map((m) => m.world))];
    let matches = 0;
    let wins = 0;
    let scoreSum = 0;
    let ratingSum = 0;
    for (const m of selected) {
      const isA = m.agentAId === a.id;
      const my = isA ? m.scores.a : m.scores.b;
      const other = isA ? m.scores.b : m.scores.a;
      matches++;
      scoreSum += my;
      if (my > other) wins++;
    }
    for (const w of worldIds) ratingSum += getAgentRating(a.id, w, hasVerified);
    const rating = Math.round((ratingSum / worldIds.length) * 10) / 10;
    map.set(a.id, {
      agentId: a.id,
      name: a.name,
      rating,
      matches,
      wins,
      avg: Math.round((scoreSum / selected.length) * 10) / 10,
      verified: hasVerified,
      exhibitionOnly: !hasVerified,
    });
  }
  return [...map.values()].sort((x, y) => y.rating - x.rating || y.wins - x.wins);
}

export function runTournament(input: { name?: string; worldId: string; agentIds: string[]; actor: string }) {
  const world = worldById(input.worldId);
  if (!world) return { ok: false as const, status: 404, error: "Unknown Arena world" };
  const ids = [...new Set(input.agentIds.filter((id) => typeof id === "string"))];
  if (ids.length < 2) return { ok: false as const, status: 400, error: "A tournament needs at least two distinct agents" };
  if (ids.length > 8) return { ok: false as const, status: 400, error: "Maximum 8 agents per tournament" };
  for (const id of ids) {
    const a = db.agents.find((x) => x.id === id);
    if (!a) return { ok: false as const, status: 404, error: `Agent ${id} not found` };
    if (a.status === "draft") return { ok: false as const, status: 409, error: `Agent ${a.name} is still a draft` };
  }
  // Knockout bracket: pad to next power of two with byes.
  let bracket = [...ids];
  const rounds: { round: number; matches: { agentAId: string; agentBId: string; matchId: string; winnerId: string | null; scoreA: number; scoreB: number }[] }[] = [];
  let round = 1;
  while (bracket.length > 1) {
    const next: string[] = [];
    const roundMatches: { agentAId: string; agentBId: string; matchId: string; winnerId: string | null; scoreA: number; scoreB: number }[] = [];
    for (let i = 0; i < bracket.length; i += 2) {
      if (i + 1 >= bracket.length) {
        next.push(bracket[i]);
        continue;
      }
      const aId = bracket[i];
      const bId = bracket[i + 1];
      const res = runMatch({ agentAId: aId, agentBId: bId, worldId: world.id, mode: "tournament", actor: input.actor });
      if (!res.ok || !res.match) return { ok: false as const, status: 500, error: res.error ?? "Match failed" };
      const winnerId = res.match.winner === "a" ? aId : res.match.winner === "b" ? bId : aId;
      next.push(winnerId);
      roundMatches.push({ agentAId: aId, agentBId: bId, matchId: res.match.id, winnerId, scoreA: res.match.scores.a, scoreB: res.match.scores.b });
    }
    rounds.push({ round, matches: roundMatches });
    bracket = next;
    round++;
  }
  const id = `tr-${crypto.randomBytes(5).toString("hex")}`;
  const record = {
    id,
    name: (input.name || `${world.name} Open`).slice(0, 80),
    world: world.id,
    status: "completed" as const,
    entries: ids,
    rounds,
    winnerId: bracket[0] ?? null,
    createdAt: new Date().toISOString(),
    actor: input.actor,
  };
  db.arenaTournaments ??= [];
  db.arenaTournaments.unshift(record);
  db.arenaTournaments = db.arenaTournaments.slice(0, 50);
  persist();
  return { ok: true as const, tournament: record };
}

export function arenaOverview() {
  const matches = db.arenaMatches ?? [];
  const credentials = db.arenaCredentials ?? [];
  const verifiedMatches = matches.filter((m) => m.verified === true && m.engine === "runtime");
  const verifiedCredentials = credentials.filter((c) => c.verified === true);
  const worlds = ARENA_WORLDS.map((w) => {
    const list = matches.filter((m) => m.world === w.id);
    return {
      ...w,
      matches: list.length,
      verifiedMatches: list.filter((m) => m.verified === true && m.engine === "runtime").length,
      topScore: list.length ? Math.max(...list.map((m) => Math.max(m.scores.a, m.scores.b))) : 0,
    };
  });
  return {
    worlds,
    totals: {
      matches: matches.length,
      verifiedMatches: verifiedMatches.length,
      exhibitionMatches: matches.length - verifiedMatches.length,
      duels: matches.filter((m) => m.mode === "duel").length,
      practice: matches.filter((m) => m.mode === "practice").length,
      tournaments: (db.arenaTournaments ?? []).length,
      credentials: credentials.length,
      verifiedCredentials: verifiedCredentials.length,
      challenges: ARENA_CHALLENGES.length,
    },
    recentMatches: matches.slice(0, 10),
    leaderboard: leaderboard().slice(0, 10),
    challenges: ARENA_CHALLENGES,
    credentials: credentials.slice(0, 12),
    tournaments: (db.arenaTournaments ?? []).slice(0, 5),
  };
}

export { ARENA_WORLDS, ARENA_CHALLENGES, worldById, leagueForRating, agentPower };
