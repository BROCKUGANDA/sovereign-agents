import { NextResponse } from "next/server";
import { getSession, parseBody, jsonProblem } from "@/lib/api-utils";
import { db } from "@/lib/db";
import { acknowledgeReveal, recoverMetadata, GenesisError } from "@/lib/genesis-protocol";
import { getMintLifecycle, getGenesisRecord } from "@/lib/genesis-protocol";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/genesis/agents/[agentId]/presentation
 *
 * body: { action: "acknowledge" } — mark the verified post-mint reveal as
 * acknowledged (never mints, always replayable).
 *
 * body: { action: "recover" } — re-run metadata verification for a confirmed
 * mint stuck in RECOVERING.
 */
export async function POST(req: Request, { params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to update this genesis presentation");
  const parsed = await parseBody(req, 8 * 1024);
  if (!parsed.ok) return parsed.response;
  const action = parsed.body.action;
  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) return jsonProblem(404, "Agent not found");

  if (action === "acknowledge") {
    const res = acknowledgeReveal(agentId, session.address);
    if (!res.ok) return jsonProblem(409, "Reveal locked", "The genesis reveal unlocks only after a verified mint and metadata confirmation");
    return NextResponse.json({ ok: true, lifecycle: res.lifecycle, record: res.record }, { headers: { "Cache-Control": "no-store" } });
  }

  if (action === "recover") {
    const lifecycle = getMintLifecycle(agentId);
    if (!lifecycle) return jsonProblem(404, "No lifecycle", "Nothing to recover for this agent");
    if (agent.owner.toLowerCase() !== session.address.toLowerCase() && !["owner", "admin"].includes(String((await import("@/lib/db")).getAdminRole(session.address)))) {
      return jsonProblem(403, "Not the owner", "Only the owner or an administrator may recover this mint");
    }
    try {
      const updated = await recoverMetadata(agentId, session.address);
      return NextResponse.json({ ok: true, lifecycle: updated, record: getGenesisRecord(agentId) ?? null }, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      if (e instanceof GenesisError) return jsonProblem(e.status, e.title, e.message);
      return jsonProblem(500, "Recovery failed", e instanceof Error ? e.message : String(e));
    }
  }

  return jsonProblem(400, "Unknown action", "action must be acknowledge or recover");
}
