import { describe, expect, test } from "bun:test";
import {
  ARENA_CHALLENGES,
  ARENA_WORLDS,
  agentPower,
  capabilityRank,
  eloUpdate,
  leagueForRating,
  mulberry32,
  seedFromString,
  simulate,
  worldById,
  type ArenaAgent,
} from "../../src/lib/arena-core";

const agentA: ArenaAgent = {
  id: "ag-a",
  name: "Alpha",
  formType: "oracle",
  primary: "#2ee6a8",
  secondary: "#3fd9ff",
  stats: { autonomy: 88, reasoning: 91, creativity: 80, interaction: 70, reliability: 86 },
  capabilities: ["research", "prediction", "spatial"],
  version: "1.0.0",
  rarity: "epic",
};

const agentB: ArenaAgent = {
  id: "ag-b",
  name: "Beta",
  formType: "sentinel",
  primary: "#ff6b81",
  secondary: "#f2c76e",
  stats: { autonomy: 72, reasoning: 68, creativity: 60, interaction: 75, reliability: 70 },
  capabilities: ["game", "negotiation"],
  version: "1.0.0",
  rarity: "rare",
};

describe("Arena engine", () => {
  test("registers six worlds with distinct ids and capability affinities", () => {
    expect(ARENA_WORLDS.length).toBe(6);
    expect(new Set(ARENA_WORLDS.map((w) => w.id)).size).toBe(6);
    for (const id of ["combat", "intelligence", "economy", "exploration", "cooperative", "adversarial"]) {
      expect(worldById(id)).toBeDefined();
    }
    expect(worldById("nope")).toBeUndefined();
  });

  test("challenge specs are valid: known world, non-empty weights, positive budgets", () => {
    expect(ARENA_CHALLENGES.length).toBeGreaterThanOrEqual(6);
    for (const c of ARENA_CHALLENGES) {
      expect(worldById(c.world)).toBeDefined();
      expect(c.resourceBudget.maxExecutionTimeMs).toBeGreaterThan(0);
      expect(c.resourceBudget.maxToolCalls).toBeGreaterThan(0);
      const weights = Object.values(c.evaluationCriteria).reduce((s, v) => s + v, 0);
      expect(weights).toBe(100);
    }
  });

  test("agentPower is bounded 1..100 and rewards capability affinity", () => {
    for (const w of ARENA_WORLDS) {
      const p = agentPower(agentA, w);
      expect(p).toBeGreaterThanOrEqual(1);
      expect(p).toBeLessThanOrEqual(100);
    }
    const researchWorld = worldById("intelligence")!;
    const withoutCaps = agentPower({ ...agentA, capabilities: [] }, researchWorld);
    const withCaps = agentPower(agentA, researchWorld);
    expect(withCaps).toBeGreaterThan(withoutCaps);
  });

  test("simulation is deterministic for the same seed and inputs across all worlds", () => {
    for (const world of ARENA_WORLDS) {
      const one = simulate({ world, a: agentA, b: agentB, seed: "deterministic-seed" });
      const two = simulate({ world, a: agentA, b: agentB, seed: "deterministic-seed" });
      expect(one.scores).toEqual(two.scores);
      expect(one.winner).toBe(two.winner);
      expect(one.events.length).toBe(two.events.length);
      expect(one.metrics).toEqual(two.metrics);
      expect(one.events.length).toBeGreaterThan(0);
    }
  });

  test("different seeds produce different trajectories (no fixed outcomes)", () => {
    const world = worldById("combat")!;
    const outcomes = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const out = simulate({ world, a: agentA, b: agentB, seed: `seed-${i}` });
      outcomes.add(`${out.scores.a}-${out.scores.b}-${out.events.length}`);
    }
    expect(outcomes.size).toBeGreaterThan(1);
  });

  test("evaluator scores are 0..100 and the winner matches the higher score", () => {
    for (const world of ARENA_WORLDS) {
      const out = simulate({ world, a: agentA, b: agentB, seed: "eval-seed" });
      expect(out.scores.a).toBeGreaterThanOrEqual(0);
      expect(out.scores.a).toBeLessThanOrEqual(100);
      expect(out.scores.b).toBeGreaterThanOrEqual(0);
      expect(out.scores.b).toBeLessThanOrEqual(100);
      if (world.id === "cooperative") {
        // Cooperative missions are team outcomes: no winner, contribution split recorded.
        expect(out.winner).toBe("draw");
        continue;
      }
      if (out.scores.a === out.scores.b) expect(out.winner).toBe("draw");
      else if (out.scores.a > out.scores.b) expect(out.winner).toBe("a");
      else expect(out.winner).toBe("b");
    }
  });

  test("every world records world-specific metrics", () => {
    const combat = simulate({ world: worldById("combat")!, a: agentA, b: agentB, seed: "s" });
    expect("damage" in combat.metrics.a).toBe(true);
    const econ = simulate({ world: worldById("economy")!, a: agentA, b: agentB, seed: "s" });
    expect("finalCapital" in econ.metrics.a).toBe(true);
    expect("finalCapital" in econ.metrics.b).toBe(true);
    const coop = simulate({ world: worldById("cooperative")!, a: agentA, b: agentB, seed: "s" });
    expect(coop.winner).toBe("draw");
    expect("objectives" in coop.metrics.a).toBe(true);
    const adv = simulate({ world: worldById("adversarial")!, a: agentA, b: agentB, seed: "s" });
    expect(Object.keys(adv.metrics.a).length).toBeGreaterThanOrEqual(5);
  });

  test("Elo updates are zero-sum-ish and reward the winner", () => {
    const upd = eloUpdate(1200, 1200, 1);
    expect(upd.a).toBe(1216);
    expect(upd.b).toBe(1184);
    const draw = eloUpdate(1200, 1200, 0.5);
    expect(draw.a).toBe(1200);
    expect(draw.b).toBe(1200);
    const upset = eloUpdate(1100, 1300, 1);
    expect(upset.a - 1100).toBeGreaterThan(16);
  });

  test("league tiers and capability ranks are monotonic and rarity-independent", () => {
    expect(leagueForRating(900).name).toBe("Rookie");
    expect(leagueForRating(1250).name).toBe("Gold");
    expect(leagueForRating(1600).name).toBe("Sovereign");
    expect(capabilityRank(0, 0, 0)).toBe("Unverified");
    expect(capabilityRank(1, 0, 50)).toBe("Tested");
    expect(capabilityRank(3, 2, 70)).toBe("Proven");
    expect(capabilityRank(10, 5, 70)).toBe("Expert");
    expect(capabilityRank(12, 8, 80)).toBe("Champion");
    expect(capabilityRank(15, 12, 90)).toBe("Grandmaster");
    // capability rank never accepts a rarity argument — signature is (matches, wins, avgScore)
    expect(capabilityRank.length).toBe(3);
  });

  test("PRNG is deterministic and in [0,1)", () => {
    const r1 = mulberry32(seedFromString("x"));
    const r2 = mulberry32(seedFromString("x"));
    for (let i = 0; i < 50; i++) {
      const v = r1();
      expect(v).toBe(r2());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(seedFromString("a")).not.toBe(seedFromString("b"));
  });
});
