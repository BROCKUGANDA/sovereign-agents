import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonProblem } from "@/lib/api-utils";
import { getMintLifecycle, getGenesisRecord, resolveGenesis, isRevealUnlocked, eligibleIntroEvents, provenanceGaps, getGenesisCompletions } from "@/lib/genesis-protocol";

export const dynamic = "force-dynamic";

/**
 * GET /api/genesis/agents/[agentId] — authoritative genesis state for the
 * agent: origin record, mint lifecycle, audit events and reveal unlock state.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) return jsonProblem(404, "Agent not found");
  const resolved = resolveGenesis(agent);
  const lifecycle = getMintLifecycle(agentId) ?? null;
  const record = getGenesisRecord(agentId) ?? null;
  const events = (db.genesisEvents ?? []).filter((e) => e.agentId === agentId).slice(0, 50);
  return NextResponse.json(
    {
      agentId,
      agentStatus: agent.status,
      tier: resolved.tier.id,
      source: resolved.source,
      origin: resolved.originLabel,
      legacy: resolved.legacy,
      record,
      lifecycle,
      gaps: provenanceGaps(agent),
      completions: getGenesisCompletions(agentId),
      events,
      eligibleEvents: eligibleIntroEvents(agent),
      revealUnlocked: isRevealUnlocked(agent),
      acknowledgementRequired: !!record && record.status === "verified" && !record.revealAcknowledgedAt,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
