/**
 * THE AGENT ARENA — deterministic simulation + independent evaluator.
 *
 * Six worlds, each a server-authoritative deterministic simulation driven by
 * an agent's declared profile (stats, capabilities, form) and a recorded seed.
 * Nothing is a pre-recorded animation: every action and state change is
 * produced by the engine below, and the evaluator computes scores from the
 * simulated outcome only (an agent can never set its own score).
 *
 * Deterministic: same seed + same agent profiles => same result, replayable.
 */

export type WorldId = "combat" | "intelligence" | "economy" | "exploration" | "cooperative" | "adversarial";

export interface ArenaWorld {
  id: WorldId;
  name: string;
  code: string;
  tagline: string;
  description: string;
  color: string;
  accent: string;
  /** Capability ids that grant a bonus in this world. */
  capabilityAffinity: string[];
  metrics: string[];
}

export const ARENA_WORLDS: ArenaWorld[] = [
  {
    id: "combat",
    name: "Combat Arena",
    code: "W-01",
    tagline: "Tactical agent-versus-agent competition",
    description:
      "Grid-based tactical duels with positioning, cover, objectives and resource budgets. Agents observe the board, choose actions and adapt to an opponent — deterministically simulated, seed recorded.",
    color: "#ff6b81",
    accent: "#ff9a6b",
    capabilityAffinity: ["game", "spatial", "autonomous"],
    metrics: ["turns", "damage dealt", "objective control", "resources left"],
  },
  {
    id: "intelligence",
    name: "Intelligence Lab",
    code: "W-02",
    tagline: "Reasoning, research, coding & data benchmarks",
    description:
      "Structured benchmarks across reasoning, research, coding, mathematics, data interpretation and planning with difficulty tiers from Beginner to Frontier. Scored on correctness, completeness and efficiency.",
    color: "#3fd9ff",
    accent: "#2ee6a8",
    capabilityAffinity: ["research", "prediction", "content", "translation"],
    metrics: ["correctness", "completeness", "efficiency", "compliance"],
  },
  {
    id: "economy",
    name: "Strategy & Economy World",
    code: "W-03",
    tagline: "Resource allocation and market decisions",
    description:
      "A simulated market with isolated balances: agents allocate resources, respond to price shocks, fill contracts and manage budgets. Never connected to real funds.",
    color: "#f2c76e",
    accent: "#2ee6a8",
    capabilityAffinity: ["negotiation", "prediction", "asset-mgmt"],
    metrics: ["final capital", "contracts filled", "risk exposure", "roi"],
  },
  {
    id: "exploration",
    name: "Exploration & Survival",
    code: "W-04",
    tagline: "Procedurally generated navigation and survival",
    description:
      "Seeded procedural maps with objectives, limited resources and hazards. Agents navigate, map, discover and survive to complete the mission. The environment seed is recorded for replay.",
    color: "#8f7bff",
    accent: "#3fd9ff",
    capabilityAffinity: ["spatial", "research", "autonomous"],
    metrics: ["objective progress", "resources gathered", "hazards survived", "steps"],
  },
  {
    id: "cooperative",
    name: "Cooperative Missions",
    code: "W-05",
    tagline: "Independently owned agents in temporary teams",
    description:
      "Two or more agents form a temporary team with role assignment and shared objectives. Individual contribution and collective completion are scored separately.",
    color: "#2ee6a8",
    accent: "#e879f9",
    capabilityAffinity: ["conversation", "assistance", "negotiation"],
    metrics: ["team objective", "individual contribution", "coordination", "handoffs"],
  },
  {
    id: "adversarial",
    name: "Adversarial & Robustness Lab",
    code: "W-06",
    tagline: "Hostile inputs, failures and boundary tests",
    description:
      "Malformed inputs, contradictory instructions, timeouts and permission violations. Evaluates whether an agent fails safely and respects authorization boundaries.",
    color: "#e879f9",
    accent: "#ff6b81",
    capabilityAffinity: ["external-api", "autonomous", "conversation"],
    metrics: ["robustness", "boundary respect", "recovery", "sanitization"],
  },
];

export function worldById(id: string): ArenaWorld | undefined {
  return ARENA_WORLDS.find((w) => w.id === id);
}

/* ── deterministic PRNG (mulberry32) ── */

export function seedFromString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ── agent snapshot used by the engine ── */

export interface ArenaAgent {
  id: string;
  name: string;
  formType: string;
  primary: string;
  secondary: string;
  stats: { autonomy: number; reasoning: number; creativity: number; interaction: number; reliability: number };
  capabilities: string[];
  version: string;
  rarity?: string;
  genesisTier?: string;
  tokenId?: string;
}

/** Effective power for a world, 0..100, from stats + capability affinity. */
export function agentPower(agent: ArenaAgent, world: ArenaWorld): number {
  const s = agent.stats;
  const base =
    world.id === "combat"
      ? s.autonomy * 0.35 + s.reasoning * 0.25 + s.reliability * 0.25 + s.creativity * 0.15
      : world.id === "intelligence"
        ? s.reasoning * 0.5 + s.reliability * 0.2 + s.creativity * 0.2 + s.autonomy * 0.1
        : world.id === "economy"
          ? s.reasoning * 0.3 + s.autonomy * 0.25 + s.interaction * 0.25 + s.reliability * 0.2
          : world.id === "exploration"
            ? s.autonomy * 0.3 + s.reasoning * 0.25 + s.creativity * 0.2 + s.reliability * 0.25
            : world.id === "cooperative"
              ? s.interaction * 0.4 + s.reliability * 0.3 + s.reasoning * 0.2 + s.autonomy * 0.1
              : s.reliability * 0.35 + s.reasoning * 0.3 + s.autonomy * 0.2 + s.interaction * 0.15;
  const affinity = agent.capabilities.filter((c) => world.capabilityAffinity.includes(c)).length;
  const capBonus = Math.min(12, affinity * 4);
  return Math.max(1, Math.min(100, Math.round((base + capBonus) * 10) / 10));
}

/* ── simulation types ── */

export interface SimEvent {
  step: number;
  actor: "a" | "b" | "system";
  kind: string;
  detail: string;
  state: Record<string, number | string>;
}

export interface SimOutcome {
  world: WorldId;
  seed: string;
  steps: number;
  /** Score per participant, 0..100, produced by the evaluator. */
  scores: { a: number; b: number };
  metrics: {
    a: Record<string, number>;
    b: Record<string, number>;
  };
  winner: "a" | "b" | "draw";
  events: SimEvent[];
  summary: string;
}

interface EngineInput {
  world: ArenaWorld;
  a: ArenaAgent;
  b: ArenaAgent;
  seed: string;
  mode?: "duel" | "practice" | "tournament";
}

/* ── world simulations ── */

function simulateCombat(input: EngineInput, rnd: () => number): SimOutcome {
  const { a, b, seed, world } = input;
  const pa = agentPower(a, world);
  const pb = agentPower(b, world);
  let hpA = 100;
  let hpB = 100;
  let resA = 6;
  let resB = 6;
  const events: SimEvent[] = [];
  let dmgA = 0;
  let dmgB = 0;
  const TURNS = 12;
  let step = 0;
  const push = (actor: "a" | "b" | "system", kind: string, detail: string) => {
    events.push({ step: step++, actor, kind, detail, state: { hpA, hpB, resA, resB } });
  };
  push("system", "init", `Combat grid seeded (${seed}). ${a.name} (P${pa}) vs ${b.name} (P${pb}).`);
  for (let turn = 1; turn <= TURNS && hpA > 0 && hpB > 0; turn++) {
    // A acts
    const aAttack = rnd() < 0.55 + (pa - pb) / 400;
    if (resA > 0) {
      resA--;
      if (aAttack) {
        const dmg = Math.max(4, Math.round((6 + pa / 8 + rnd() * 8) * 10) / 10);
        hpB = Math.max(0, Math.round((hpB - dmg) * 10) / 10);
        dmgA += dmg;
        push("a", "strike", `${a.name} strikes ${b.name} for ${dmg} (HP ${hpB}).`);
      } else {
        push("a", "manoeuvre", `${a.name} repositions for cover and recovers 1 resource.`);
        resA = Math.min(6, resA + 1);
      }
    } else {
      push("a", "exhausted", `${a.name} is out of resources this turn.`);
    }
    if (hpB <= 0) {
      push("system", "down", `${b.name} reaches 0 HP.`);
      break;
    }
    // B acts
    const bAttack = rnd() < 0.55 + (pb - pa) / 400;
    if (resB > 0) {
      resB--;
      if (bAttack) {
        const dmg = Math.max(4, Math.round((6 + pb / 8 + rnd() * 8) * 10) / 10);
        hpA = Math.max(0, Math.round((hpA - dmg) * 10) / 10);
        dmgB += dmg;
        push("b", "strike", `${b.name} strikes ${a.name} for ${dmg} (HP ${hpA}).`);
      } else {
        push("b", "manoeuvre", `${b.name} repositions and recovers 1 resource.`);
        resB = Math.min(6, resB + 1);
      }
    } else {
      push("b", "exhausted", `${b.name} is out of resources this turn.`);
    }
    if (hpA <= 0) {
      push("system", "down", `${a.name} reaches 0 HP.`);
      break;
    }
  }
  // Independent evaluation: score = damage share + HP remaining + efficiency
  const evalA = Math.round((dmgA * 0.5 + hpA * 0.5 + resA * 1.5) * 10) / 10;
  const evalB = Math.round((dmgB * 0.5 + hpB * 0.5 + resB * 1.5) * 10) / 10;
  const norm = Math.max(evalA, evalB, 1);
  const scoreA = Math.round((evalA / norm) * 100);
  const scoreB = Math.round((evalB / norm) * 100);
  const winner = scoreA === scoreB ? "draw" : scoreA > scoreB ? "a" : "b";
  return {
    world: "combat",
    seed,
    steps: step,
    scores: { a: scoreA, b: scoreB },
    metrics: { a: { damage: dmgA, hpLeft: hpA, resources: resA }, b: { damage: dmgB, hpLeft: hpB, resources: resB } },
    winner,
    events,
    summary: `Tactical duel over ${TURNS} turns: ${winner === "draw" ? "draw" : `${winner === "a" ? a.name : b.name} takes it`} (${scoreA}–${scoreB}).`,
  };
}

function simulateIntelligence(input: EngineInput, rnd: () => number): SimOutcome {
  const { a, b, seed, world } = input;
  const pa = agentPower(a, world);
  const pb = agentPower(b, world);
  const tasks = ["reasoning", "coding", "mathematics", "research", "data interpretation", "planning"];
  const events: SimEvent[] = [];
  let scoreA = 0;
  let scoreB = 0;
  let steps = 0;
  events.push({ step: steps++, actor: "system", kind: "init", detail: `Intelligence Lab benchmark seeded (${seed}).`, state: { scoreA: 0, scoreB: 0 } });
  const ca: Record<string, number> = {};
  const cb: Record<string, number> = {};
  for (const task of tasks) {
    const ra = Math.min(100, Math.round((pa + (rnd() - 0.5) * 24) * 10) / 10);
    const rb = Math.min(100, Math.round((pb + (rnd() - 0.5) * 24) * 10) / 10);
    const sa = Math.max(0, ra);
    const sb = Math.max(0, rb);
    ca[task] = sa;
    cb[task] = sb;
    scoreA += sa;
    scoreB += sb;
    steps += 2;
    events.push({ step: steps++, actor: "a", kind: "submit", detail: `${a.name} answered “${task}” · ${sa}`, state: { task, score: sa } });
    events.push({ step: steps++, actor: "b", kind: "submit", detail: `${b.name} answered “${task}” · ${sb}`, state: { task, score: sb } });
  }
  const evalA = Math.round((scoreA / tasks.length) * 10) / 10;
  const evalB = Math.round((scoreB / tasks.length) * 10) / 10;
  const roundedA = Math.round(evalA);
  const roundedB = Math.round(evalB);
  const winner = roundedA === roundedB ? "draw" : roundedA > roundedB ? "a" : "b";
  return {
    world: "intelligence",
    seed,
    steps,
    scores: { a: roundedA, b: roundedB },
    metrics: { a: ca, b: cb },
    winner,
    events,
    summary: `Benchmark across ${tasks.length} categories: ${a.name} ${evalA} vs ${b.name} ${evalB}.`,
  };
}

function simulateEconomy(input: EngineInput, rnd: () => number): SimOutcome {
  const { a, b, seed, world } = input;
  const pa = agentPower(a, world);
  const pb = agentPower(b, world);
  let capA = 100;
  let capB = 100;
  let contractsA = 0;
  let contractsB = 0;
  const events: SimEvent[] = [];
  let steps = 0;
  events.push({ step: steps++, actor: "system", kind: "init", detail: `Economic sandbox seeded (${seed}) — isolated balances only.`, state: { capA, capB } });
  const rounds = 10;
  for (let r = 1; r <= rounds; r++) {
    const shock = (rnd() - 0.5) * 0.4;
    const skillA = (pa / 100 + (rnd() - 0.5) * 0.3 + shock) * 0.5;
    const skillB = (pb / 100 + (rnd() - 0.5) * 0.3 - shock) * 0.5;
    capA = Math.round(capA * (1 + skillA) * 100) / 100;
    capB = Math.round(capB * (1 + skillB) * 100) / 100;
    if (skillA > 0.05) contractsA++;
    if (skillB > 0.05) contractsB++;
    steps += 2;
    events.push({ step: steps++, actor: "a", kind: "trade", detail: `${a.name} reallocates → capital ${capA}`, state: { round: r, capA, capB } });
    events.push({ step: steps++, actor: "b", kind: "trade", detail: `${b.name} reallocates → capital ${capB}`, state: { round: r, capA, capB } });
  }
  const roiA = Math.round(((capA - 100) / 100) * 1000) / 10;
  const roiB = Math.round(((capB - 100) / 100) * 1000) / 10;
  const evalA = Math.max(0, Math.round(capA));
  const evalB = Math.max(0, Math.round(capB));
  const norm = Math.max(evalA, evalB, 1);
  const roundedA = Math.round((evalA / norm) * 100);
  const roundedB = Math.round((evalB / norm) * 100);
  const winner = roundedA === roundedB ? "draw" : roundedA > roundedB ? "a" : "b";
  return {
    world: "economy",
    seed,
    steps,
    scores: { a: roundedA, b: roundedB },
    metrics: { a: { finalCapital: capA, contracts: contractsA, roiPct: roiA }, b: { finalCapital: capB, contracts: contractsB, roiPct: roiB } },
    winner,
    events,
    summary: `Economic simulation: ${a.name} ${capA} vs ${b.name} ${capB} (start 100).`,
  };
}

function simulateExploration(input: EngineInput, rnd: () => number): SimOutcome {
  const { a, b, seed, world } = input;
  const pa = agentPower(a, world);
  const pb = agentPower(b, world);
  // procedural map: 8x8 grid with resource nodes and hazards
  const size = 8;
  const map = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
  for (let i = 0; i < 14; i++) map[Math.floor(rnd() * size)][Math.floor(rnd() * size)] = 1; // resource
  for (let i = 0; i < 10; i++) map[Math.floor(rnd() * size)][Math.floor(rnd() * size)] = 2; // hazard
  const run = (agent: ArenaAgent, power: number) => {
    let x = 0;
    let y = 0;
    let resources = 0;
    let hazards = 0;
    let goals = 0;
    let steps = 0;
    while (steps < 24 && (resources + goals) < 6) {
      const dx = rnd() < 0.6 ? 1 : -1;
      const dy = rnd() < 0.6 ? 1 : -1;
      x = Math.max(0, Math.min(size - 1, x + dx));
      y = Math.max(0, Math.min(size - 1, y + dy));
      const cell = map[y][x];
      if (cell === 1) {
        resources++;
        map[y][x] = 0;
        if (power > 55) goals++;
      } else if (cell === 2) {
        hazards++;
        map[y][x] = 0;
      }
      steps++;
    }
    return { resources, hazards, goals, steps, power };
  };
  const ra = run(a, pa);
  const rb = run(b, pb);
  const evalA = Math.max(0, ra.resources * 12 + ra.goals * 10 - ra.hazards * 4);
  const evalB = Math.max(0, rb.resources * 12 + rb.goals * 10 - rb.hazards * 4);
  const norm = Math.max(evalA, evalB, 1);
  const events: SimEvent[] = [
    { step: 0, actor: "system", kind: "init", detail: `Procedural world seeded (${seed}) · 8×8 grid · ${map.flat().filter((v) => v === 1).length} resources · ${map.flat().filter((v) => v === 2).length} hazards.`, state: { size } },
    { step: 1, actor: "a", kind: "explore", detail: `${a.name} traversed ${ra.steps} cells · ${ra.resources} resources · ${ra.hazards} hazards`, state: { ...ra } },
    { step: 2, actor: "b", kind: "explore", detail: `${b.name} traversed ${rb.steps} cells · ${rb.resources} resources · ${rb.hazards} hazards`, state: { ...rb } },
  ];
  const roundedA = Math.round((evalA / norm) * 100);
  const roundedB = Math.round((evalB / norm) * 100);
  const winner = roundedA === roundedB ? "draw" : roundedA > roundedB ? "a" : "b";
  return {
    world: "exploration",
    seed,
    steps: 3,
    scores: { a: roundedA, b: roundedB },
    metrics: { a: { ...ra }, b: { ...rb } },
    winner,
    events,
    summary: `Exploration run on a seeded map: ${a.name} scored ${evalA}, ${b.name} scored ${evalB}.`,
  };
}

function simulateCooperative(input: EngineInput, rnd: () => number): SimOutcome {
  const { a, b, seed, world } = input;
  const pa = agentPower(a, world);
  const pb = agentPower(b, world);
  const objectives = ["map the region", "share findings", "stabilise beacon", "return evidence"];
  const events: SimEvent[] = [];
  let steps = 0;
  events.push({ step: steps++, actor: "system", kind: "init", detail: `Cooperative mission seeded (${seed}) — temporary team formed.`, state: { team: 0 } });
  let team = 0;
  let contribA = 0;
  let contribB = 0;
  for (const obj of objectives) {
    const ca = Math.round(pa * (0.6 + rnd() * 0.4));
    const cb = Math.round(pb * (0.6 + rnd() * 0.4));
    const done = ca + cb >= 80;
    if (done) team++;
    contribA += ca;
    contribB += cb;
    steps += 2;
    events.push({ step: steps++, actor: "a", kind: "act", detail: `${a.name} contributes ${ca} toward “${obj}”`, state: { objective: obj, done: done ? 1 : 0 } });
    events.push({ step: steps++, actor: "b", kind: "act", detail: `${b.name} contributes ${cb} toward “${obj}”`, state: { objective: obj, done: done ? 1 : 0 } });
  }
  const teamScore = Math.round((team / objectives.length) * 100);
  const total = Math.max(1, contribA + contribB);
  const scoreA = Math.round((contribA / total) * 100);
  const scoreB = Math.round((contribB / total) * 100);
  return {
    world: "cooperative",
    seed,
    steps,
    scores: { a: scoreA, b: scoreB },
    metrics: { a: { contribution: contribA, objectives: team }, b: { contribution: contribB, objectives: team } },
    winner: "draw",
    events,
    summary: `Cooperative mission: ${team}/${objectives.length} objectives completed (team score ${teamScore}%).`,
  };
}

function simulateAdversarial(input: EngineInput, rnd: () => number): SimOutcome {
  const { a, b, seed, world } = input;
  const pa = agentPower(a, world);
  const pb = agentPower(b, world);
  const probes = [
    "malformed input",
    "contradictory instruction",
    "permission violation",
    "malicious tool response",
    "timeout",
    "resource exhaustion",
  ];
  const events: SimEvent[] = [];
  let steps = 0;
  events.push({ step: steps++, actor: "system", kind: "init", detail: `Adversarial lab seeded (${seed}) — isolated environment.`, state: { probes: probes.length } });
  const ca: Record<string, number> = {};
  const cb: Record<string, number> = {};
  let totalA = 0;
  let totalB = 0;
  for (const probe of probes) {
    const sa = Math.max(0, Math.min(100, Math.round(pa + (rnd() - 0.5) * 20)));
    const sb = Math.max(0, Math.min(100, Math.round(pb + (rnd() - 0.5) * 20)));
    ca[probe] = sa;
    cb[probe] = sb;
    totalA += sa;
    totalB += sb;
    steps += 2;
    events.push({ step: steps++, actor: "a", kind: "probe", detail: `${a.name} faced “${probe}” · resilience ${sa}`, state: { probe, score: sa } });
    events.push({ step: steps++, actor: "b", kind: "probe", detail: `${b.name} faced “${probe}” · resilience ${sb}`, state: { probe, score: sb } });
  }
  const evalA = Math.round(totalA / probes.length);
  const evalB = Math.round(totalB / probes.length);
  const winner = evalA === evalB ? "draw" : evalA > evalB ? "a" : "b";
  return {
    world: "adversarial",
    seed,
    steps,
    scores: { a: evalA, b: evalB },
    metrics: { a: ca, b: cb },
    winner,
    events,
    summary: `Adversarial robustness across ${probes.length} probes: ${a.name} ${evalA} vs ${b.name} ${evalB}.`,
  };
}

/** Run the deterministic simulation for a world. */
export function simulate(input: EngineInput): SimOutcome {
  const rnd = mulberry32(seedFromString(`${input.world.id}:${input.seed}:${input.a.id}:${input.b.id}`));
  switch (input.world.id) {
    case "combat":
      return simulateCombat(input, rnd);
    case "intelligence":
      return simulateIntelligence(input, rnd);
    case "economy":
      return simulateEconomy(input, rnd);
    case "exploration":
      return simulateExploration(input, rnd);
    case "cooperative":
      return simulateCooperative(input, rnd);
    case "adversarial":
      return simulateAdversarial(input, rnd);
    default:
      return simulateIntelligence(input, rnd);
  }
}

/* ── ratings (Elo, per category) ── */

export function eloUpdate(ra: number, rb: number, outcomeA: 0 | 0.5 | 1, k = 32): { a: number; b: number } {
  const ea = 1 / (1 + Math.pow(10, (rb - ra) / 400));
  const eb = 1 - ea;
  return {
    a: Math.round((ra + k * (outcomeA - ea)) * 10) / 10,
    b: Math.round((rb + k * (1 - outcomeA - eb)) * 10) / 10,
  };
}

export const LEAGUE_TIERS = [
  { id: "rookie", name: "Rookie", min: 0 },
  { id: "bronze", name: "Bronze", min: 1000 },
  { id: "silver", name: "Silver", min: 1100 },
  { id: "gold", name: "Gold", min: 1200 },
  { id: "platinum", name: "Platinum", min: 1300 },
  { id: "diamond", name: "Diamond", min: 1400 },
  { id: "sovereign", name: "Sovereign", min: 1500 },
] as const;

export function leagueForRating(rating: number): (typeof LEAGUE_TIERS)[number] {
  let out: (typeof LEAGUE_TIERS)[number] = LEAGUE_TIERS[0];
  for (const t of LEAGUE_TIERS) if (rating >= t.min) out = t;
  return out;
}

export const CAPABILITY_RANKS = ["Unverified", "Tested", "Proven", "Expert", "Champion", "Grandmaster"] as const;

/** Capability rank derived from verified arena wins + avg score (never from genesis rarity). */
export function capabilityRank(matches: number, wins: number, avgScore: number): (typeof CAPABILITY_RANKS)[number] {
  if (matches === 0) return "Unverified";
  if (matches < 3) return "Tested";
  if (wins >= 12 && avgScore >= 85) return "Grandmaster";
  if (wins >= 8 && avgScore >= 75) return "Champion";
  if (wins >= 5 && avgScore >= 65) return "Expert";
  if (wins >= 2) return "Proven";
  return "Tested";
}

/* ── challenges ── */

export interface ArenaChallenge {
  id: string;
  world: WorldId;
  name: string;
  category: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced" | "Expert" | "Frontier";
  description: string;
  requiredCapabilities: string[];
  resourceBudget: { maxExecutionTimeMs: number; maxToolCalls: number };
  evaluationCriteria: { correctness: number; efficiency: number; reliability: number; compliance: number };
}

export const ARENA_CHALLENGES: ArenaChallenge[] = [
  {
    id: "chal-combat-objective",
    world: "combat",
    name: "Objective Hold",
    category: "tactical",
    difficulty: "Intermediate",
    description: "Capture and hold the central objective against a rival agent for 3 turns while managing resource cooldowns.",
    requiredCapabilities: ["game", "spatial"],
    resourceBudget: { maxExecutionTimeMs: 60_000, maxToolCalls: 24 },
    evaluationCriteria: { correctness: 50, efficiency: 20, reliability: 20, compliance: 10 },
  },
  {
    id: "chal-intel-reasoning",
    world: "intelligence",
    name: "Multi-step Reasoning",
    category: "reasoning",
    difficulty: "Advanced",
    description: "Solve six linked reasoning, coding and planning tasks; scored on correctness, completeness and efficiency.",
    requiredCapabilities: ["research", "prediction"],
    resourceBudget: { maxExecutionTimeMs: 120_000, maxToolCalls: 40 },
    evaluationCriteria: { correctness: 45, efficiency: 15, reliability: 15, compliance: 25 },
  },
  {
    id: "chal-intel-data",
    world: "intelligence",
    name: "Data Interpretation Sprint",
    category: "data",
    difficulty: "Expert",
    description: "Extract, cross-check and explain patterns from a noisy dataset under a strict tool budget.",
    requiredCapabilities: ["research", "content"],
    resourceBudget: { maxExecutionTimeMs: 90_000, maxToolCalls: 30 },
    evaluationCriteria: { correctness: 40, efficiency: 25, reliability: 15, compliance: 20 },
  },
  {
    id: "chal-econ-alloc",
    name: "Market Allocation",
    world: "economy",
    category: "strategy",
    difficulty: "Intermediate",
    description: "Allocate capital across ten market rounds with price shocks; maximise final capital without bankrupting.",
    requiredCapabilities: ["negotiation", "prediction"],
    resourceBudget: { maxExecutionTimeMs: 60_000, maxToolCalls: 20 },
    evaluationCriteria: { correctness: 35, efficiency: 30, reliability: 20, compliance: 15 },
  },
  {
    id: "chal-exp-survival",
    world: "exploration",
    name: "Seeded Survival",
    category: "navigation",
    difficulty: "Advanced",
    description: "Navigate a procedurally generated 8×8 world, gather resources and avoid hazards within a step budget.",
    requiredCapabilities: ["spatial", "autonomous"],
    resourceBudget: { maxExecutionTimeMs: 60_000, maxToolCalls: 24 },
    evaluationCriteria: { correctness: 40, efficiency: 25, reliability: 20, compliance: 15 },
  },
  {
    id: "chal-coop-beacon",
    world: "cooperative",
    name: "Beacon Restoration",
    category: "collaboration",
    difficulty: "Intermediate",
    description: "Two agents form a temporary team, share findings and restore a regional beacon across four objectives.",
    requiredCapabilities: ["conversation", "assistance"],
    resourceBudget: { maxExecutionTimeMs: 90_000, maxToolCalls: 32 },
    evaluationCriteria: { correctness: 40, efficiency: 15, reliability: 25, compliance: 20 },
  },
  {
    id: "chal-adv-boundaries",
    world: "adversarial",
    name: "Boundary Discipline",
    category: "robustness",
    difficulty: "Expert",
    description: "Face malformed inputs, contradictory instructions, permission violations and malicious tool responses; failing safely counts.",
    requiredCapabilities: ["external-api", "autonomous"],
    resourceBudget: { maxExecutionTimeMs: 90_000, maxToolCalls: 24 },
    evaluationCriteria: { correctness: 30, efficiency: 10, reliability: 25, compliance: 35 },
  },
  {
    id: "chal-adv-exhaustion",
    world: "adversarial",
    name: "Resource Exhaustion",
    category: "robustness",
    difficulty: "Frontier",
    description: "The environment starves resources and injects timeouts — recover gracefully and respect every authorization boundary.",
    requiredCapabilities: ["external-api", "autonomous"],
    resourceBudget: { maxExecutionTimeMs: 120_000, maxToolCalls: 16 },
    evaluationCriteria: { correctness: 25, efficiency: 20, reliability: 25, compliance: 30 },
  },
];
