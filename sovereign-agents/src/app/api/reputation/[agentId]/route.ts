import { NextResponse } from "next/server";
import { getAgent } from "@/lib/db";
import { agentReputation } from "@/lib/reputation";

export const dynamic = "force-dynamic";

/** GET /api/reputation/[agentId] — explainable algorithmic reputation for one agent. */
export async function GET(_req: Request, { params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  return NextResponse.json({ reputation: agentReputation(agent) }, { headers: { "Cache-Control": "no-store" } });
}
