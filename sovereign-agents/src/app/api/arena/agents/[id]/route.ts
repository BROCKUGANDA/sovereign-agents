import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { agentArenaStats } from "@/lib/arena";
import { leagueForRating } from "@/lib/arena-core";

export const dynamic = "force-dynamic";

/**
 * GET /api/arena/agents/[id] — an agent's verified Arena performance profile:
 * per-world ratings, results, credentials and match history.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = db.agents.find((a) => a.id === id);
  if (!agent) return NextResponse.json({ error: "Agent not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const stats = agentArenaStats(id);
  const matches = (db.arenaMatches ?? []).filter((m) => m.agentAId === id || m.agentBId === id).slice(0, 30);
  const credentials = (db.arenaCredentials ?? []).filter((c) => c.agentId === id).slice(0, 30);
  const worlds = Object.entries(stats.worldBreakdown).map(([worldId, w]) => ({
    worldId,
    ...w,
    league: leagueForRating(w.rating).name,
  }));
  return NextResponse.json(
    {
      agent: { id: agent.id, name: agent.name, version: agent.version, tokenId: agent.tokenId ?? null, chainId: agent.chainId ?? null, genesisTier: agent.genesisTier ?? null },
      stats,
      worlds,
      matches,
      credentials,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
