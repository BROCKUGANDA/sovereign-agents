/**
 * Deterministic, explainable agent reputation.
 *
 * This is an algorithmic score derived only from persisted, verifiable signals
 * (verified Arena credentials, Genesis record, completed sales, live
 * deployments and community reviews). It is NOT a universal or opaque model:
 * every component and weight is listed in the returned breakdown, and the same
 * state always produces the same score.
 */
import { db } from "@/lib/db";
import { agentArenaStats } from "@/lib/arena";
import { currentVerifiedCredentials } from "@/lib/arena/verified";
import { resolveGenesis } from "@/lib/genesis-protocol";
import type { Agent } from "@/lib/types";

export const REPUTATION_WEIGHTS = {
  verifiedArena: 0.4,
  genesis: 0.2,
  market: 0.15,
  deployment: 0.15,
  community: 0.1,
} as const;

export const REPUTATION_VERSION = "1.0.0";

export interface ReputationComponent {
  key: keyof typeof REPUTATION_WEIGHTS;
  label: string;
  /** Normalized 0..100 score for this component. */
  score: number;
  /** 0..1 weight applied to the total. */
  weight: number;
  /** Raw counted facts behind the component. */
  signals: Record<string, number | string | string[]>;
}

export interface AgentReputation {
  agentId: string;
  agentName: string;
  score: number;
  grade: "S+" | "S" | "A" | "B" | "C" | "D";
  version: string;
  components: ReputationComponent[];
  /** Human-readable note about what the score does and does not claim. */
  disclaimer: string;
  computedAt: string;
}

const TIER_SCORE: Record<string, number> = {
  initiate: 20,
  ascendant: 40,
  elite: 60,
  sovereign: 80,
  transcendent: 100,
};

function clamp100(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function gradeFor(score: number): AgentReputation["grade"] {
  if (score >= 900) return "S+";
  if (score >= 800) return "S";
  if (score >= 680) return "A";
  if (score >= 520) return "B";
  if (score >= 340) return "C";
  return "D";
}

export function agentReputation(agent: Agent): AgentReputation {
  const stats = agentArenaStats(agent.id);
  const creds = currentVerifiedCredentials(agent.id);
  const verifiedCreds = creds.filter((c) => c.verified === true && c.kind === "verified");
  const capabilities = [...new Set(verifiedCreds.map((c) => c.capabilityId).filter((x): x is string => !!x))];

  /* verified arena: capability breadth (up to 40) + verified match activity
     (up to 20) + verified win rate (up to 25) + average verified score (up to 15). */
  const capPoints = Math.min(capabilities.length, 4) * 10;
  const matchPoints = Math.min(stats.verifiedMatches, 5) * 4;
  const verifiedDecisions = stats.verifiedWins + stats.verifiedLosses + stats.verifiedDraws;
  const winRate = verifiedDecisions ? (stats.verifiedWins / verifiedDecisions) * 100 : 0;
  const winPoints = stats.verifiedMatches > 0 ? (Math.min(winRate, 100) / 100) * 25 : 0;
  const scorePoints = stats.verifiedMatches > 0 ? (Math.min(stats.verifiedAvgScore, 100) / 100) * 15 : 0;
  const verifiedArenaScore = clamp100(capPoints + matchPoints + winPoints + scorePoints);

  const genesis = resolveGenesis(agent);
  const tier = genesis.tier.id;
  const genesisScore = TIER_SCORE[tier] ?? 20;

  /* market: completed sales in provenance (up to 3) + sale value tier. */
  const soldEvents = agent.provenance.filter((p) => p.type === "sold");
  const salePoints = Math.min(soldEvents.length, 3) * 25;
  const lastSale = agent.lastSaleEth ?? 0;
  const valuePoints = lastSale > 0 ? Math.min(25, Math.log10(lastSale * 10 + 1) * 20) : 0;
  const marketScore = clamp100(salePoints + valuePoints);

  /* deployment: live deployment count (up to 3). */
  const liveDeployments = db.deployments.filter((d) => d.agentId === agent.id && d.status === "live").length;
  const deploymentScore = clamp100(Math.min(liveDeployments, 3) * 33.34);

  /* community: review average (up to 70) + review volume (up to 30). */
  const reviews = db.reviews.filter((r) => r.agentId === agent.id);
  const reviewAvg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;
  const reviewAvgPoints = reviews.length ? (Math.min(reviewAvg, 5) / 5) * 70 : 0;
  const reviewVolumePoints = Math.min(reviews.length, 5) * 6;
  const communityScore = clamp100(reviewAvgPoints + reviewVolumePoints);

  const components: ReputationComponent[] = [
    {
      key: "verifiedArena",
      label: "Verified Arena",
      score: verifiedArenaScore,
      weight: REPUTATION_WEIGHTS.verifiedArena,
      signals: {
        verifiedCapabilities: capabilities,
        verifiedMatches: stats.verifiedMatches,
        verifiedWins: stats.verifiedWins,
        verifiedWinRatePct: Math.round(winRate * 10) / 10,
        verifiedAvgScore: stats.verifiedAvgScore,
      },
    },
    {
      key: "genesis",
      label: "Genesis provenance",
      score: genesisScore,
      weight: REPUTATION_WEIGHTS.genesis,
      signals: { tier, source: genesis.source ?? "legacy" },
    },
    {
      key: "market",
      label: "Market history",
      score: marketScore,
      weight: REPUTATION_WEIGHTS.market,
      signals: { completedSales: soldEvents.length, lastSaleEth: lastSale },
    },
    {
      key: "deployment",
      label: "Live deployments",
      score: deploymentScore,
      weight: REPUTATION_WEIGHTS.deployment,
      signals: { liveDeployments },
    },
    {
      key: "community",
      label: "Community reviews",
      score: communityScore,
      weight: REPUTATION_WEIGHTS.community,
      signals: { reviews: reviews.length, averageRating: Math.round(reviewAvg * 10) / 10 },
    },
  ];

  const score = Math.round(components.reduce((sum, c) => sum + c.score * c.weight, 0));

  return {
    agentId: agent.id,
    agentName: agent.name,
    score,
    grade: gradeFor(score),
    version: REPUTATION_VERSION,
    components,
    disclaimer:
      "Deterministic platform score from verified Arena results, Genesis provenance, completed sales, live deployments and reviews. It is not a universal or transferable credit rating.",
    computedAt: new Date().toISOString(),
  };
}

export function reputationLeaderboard(limit = 50): AgentReputation[] {
  const list = db.agents
    .filter((a) => a.status !== "draft")
    .map(agentReputation)
    .sort((a, b) => b.score - a.score || a.agentName.localeCompare(b.agentName));
  return list.slice(0, Math.max(1, Math.min(limit, 200)));
}
