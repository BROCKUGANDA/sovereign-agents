import { NextResponse } from "next/server";
import { getSession, parseBody, jsonProblem } from "@/lib/api-utils";
import { completeProvenance, getGenesisCompletions, provenanceGaps, getGenesisRecord, GenesisError } from "@/lib/genesis-protocol";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/agents/[id]/genesis/complete
 *
 * Owner-only append-only provenance attestation. Clears a provenance gap
 * without rewriting the sealed genesis record. Field-to-origin pairing is
 * enforced, and already-recorded fields return 409.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect the owner wallet to attest provenance");
  const parsed = await parseBody(req, 16 * 1024);
  if (!parsed.ok) return parsed.response;
  try {
    const res = completeProvenance({ agentId: id, actor: session.address, field: parsed.body.field, value: parsed.body.value });
    return NextResponse.json({ completion: res.completion, gaps: res.gaps }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof GenesisError) return jsonProblem(e.status, e.title, e.message, { code: e.code });
    return jsonProblem(500, "Could not attest provenance", e instanceof Error ? e.message : String(e));
  }
}

/** GET /api/agents/[id]/genesis/complete — open gaps, completions and the sealed record's key fields. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = db.agents.find((a) => a.id === id);
  if (!agent) return jsonProblem(404, "Agent not found");
  const record = getGenesisRecord(id);
  return NextResponse.json(
    {
      agentId: id,
      gaps: provenanceGaps(agent),
      completions: getGenesisCompletions(id),
      sealed: record
        ? {
            source: record.source,
            templateId: record.templateId,
            parentAgentId: record.parentAgentId,
            importFramework: record.importFramework,
            contributors: record.contributors,
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
