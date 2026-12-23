import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession, parseBody, jsonProblem } from "@/lib/api-utils";
import { grantRuntimeAccess, revokeRuntimeGrants, listRuntimeGrants } from "@/lib/arena/runtime-registry";
import { RuntimeConfigError } from "@/lib/arena/runtime";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/agents/[id]/grants — owner-only list of execution grants. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect the owner wallet to view execution grants");
  const agent = db.agents.find((a) => a.id === id);
  if (!agent) return jsonProblem(404, "Agent not found");
  if (agent.owner.toLowerCase() !== session.address.toLowerCase()) return jsonProblem(403, "Not the owner", "Only the owner can view execution grants");
  return NextResponse.json({ grants: listRuntimeGrants(id) }, { headers: { "Cache-Control": "no-store" } });
}

/** POST /api/agents/[id]/grants — owner grants capability/tool-scoped execution to an operator. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect the owner wallet to grant execution access");
  const parsed = await parseBody(req, 16 * 1024);
  if (!parsed.ok) return parsed.response;
  try {
    const grant = grantRuntimeAccess({
      agentId: id,
      owner: session.address,
      address: parsed.body.address,
      capabilities: parsed.body.capabilities,
      tools: parsed.body.tools,
      expiresAt: parsed.body.expiresAt,
    });
    return NextResponse.json({ grant }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof RuntimeConfigError) return jsonProblem(e.status, "Grant rejected", e.message, { code: e.code });
    return jsonProblem(500, "Could not create grant", e instanceof Error ? e.message : String(e));
  }
}

/** DELETE /api/agents/[id]/grants — owner revokes all grants (or one address via ?address=). */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect the owner wallet to revoke execution access");
  const address = new URL(req.url).searchParams.get("address") ?? undefined;
  try {
    const revoked = revokeRuntimeGrants(id, session.address, address);
    return NextResponse.json({ ok: true, revoked }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof RuntimeConfigError) return jsonProblem(e.status, "Revocation rejected", e.message, { code: e.code });
    return jsonProblem(500, "Could not revoke grants", e instanceof Error ? e.message : String(e));
  }
}
