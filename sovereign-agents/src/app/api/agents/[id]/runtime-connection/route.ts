import { NextResponse } from "next/server";
import { db, persist } from "@/lib/db";
import { getSession, parseBody, jsonProblem } from "@/lib/api-utils";
import { connectRuntime, publicRuntimeConnection } from "@/lib/arena/runtime-registry";
import { RuntimeConfigError } from "@/lib/arena/runtime";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/agents/[id]/runtime-connection — public (non-secret) runtime binding. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = db.agents.find((a) => a.id === id);
  if (!agent) return jsonProblem(404, "Agent not found");
  return NextResponse.json({ connection: publicRuntimeConnection(id) }, { headers: { "Cache-Control": "no-store" } });
}

/** POST /api/agents/[id]/runtime-connection — owner configures the execution runtime. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect the owner wallet to configure a runtime");
  const parsed = await parseBody(req, 32 * 1024);
  if (!parsed.ok) return parsed.response;
  try {
    const connection = connectRuntime(id, session.address, parsed.body);
    return NextResponse.json({ connection: publicRuntimeConnection(id), fingerprint: connection.fingerprint }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof RuntimeConfigError) return jsonProblem(e.status, "Runtime configuration rejected", e.message, { code: e.code });
    return jsonProblem(500, "Could not configure runtime", e instanceof Error ? e.message : String(e));
  }
}

/** DELETE /api/agents/[id]/runtime-connection — owner disconnects the runtime; verified badges become stale. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect the owner wallet to manage this runtime");
  const agent = db.agents.find((a) => a.id === id);
  if (!agent) return jsonProblem(404, "Agent not found");
  if (agent.owner.toLowerCase() !== session.address.toLowerCase()) return jsonProblem(403, "Not the owner", "Only the current owner may disconnect this runtime");
  delete db.runtimeConnections?.[id];
  persist();
  return NextResponse.json({ ok: true, connection: null }, { headers: { "Cache-Control": "no-store" } });
}
