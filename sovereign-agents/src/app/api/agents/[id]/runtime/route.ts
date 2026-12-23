import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession, jsonProblem, ok } from "@/lib/api-utils";
import {
  deleteRuntimeCredential,
  getRuntimeCredential,
  probeRuntimeEndpoint,
  recordVaultTest,
  setRuntimeCredential,
  vaultStatus,
} from "@/lib/runtime-vault";
import { z } from "zod";

export const dynamic = "force-dynamic";

const credentialSchema = z.object({
  provider: z.string().min(1).max(40),
  credential: z.string().min(4).max(4096),
});

const testSchema = z.object({
  endpoint: z.string().max(2048).optional(),
});

/**
 * GET /api/agents/[id]/runtime — vault status + runtime endpoint (owner only).
 * Never returns the stored credential.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = db.agents.find((a) => a.id === id);
  if (!agent) return jsonProblem(404, "Agent not found");
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to inspect runtime credentials");
  if (agent.owner.toLowerCase() !== session.address.toLowerCase()) {
    return jsonProblem(403, "Not the owner", "Only the agent owner can inspect runtime credentials");
  }
  return ok({
    agentId: agent.id,
    runtime: { provider: agent.runtime.provider, model: agent.runtime.model, status: agent.runtime.status, endpoint: agent.runtime.endpoint ?? null },
    vault: vaultStatus(id),
  });
}

/**
 * POST /api/agents/[id]/runtime
 *  - { action: "store", provider, credential }  — encrypt and store (AES-256-GCM)
 *  - { action: "test", endpoint? }              — real HTTP probe of the runtime endpoint
 *  - { action: "delete" }                      — remove stored credential
 * Owner only.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = db.agents.find((a) => a.id === id);
  if (!agent) return jsonProblem(404, "Agent not found");
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before managing runtime credentials");
  if (agent.owner.toLowerCase() !== session.address.toLowerCase()) {
    return jsonProblem(403, "Not the owner", "Only the agent owner can manage runtime credentials");
  }
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") return jsonProblem(400, "Invalid request", "action is required");
  const action = body.action;

  if (action === "store") {
    const parsed = credentialSchema.safeParse(body);
    if (!parsed.success) return jsonProblem(400, "Invalid credential", parsed.error.issues.map((i) => i.message).join("; "));
    const entry = setRuntimeCredential(id, parsed.data.provider, parsed.data.credential);
    return NextResponse.json(
      { vault: { agentId: entry.agentId, provider: entry.provider, stored: true, updatedAt: entry.updatedAt, lastTest: null } },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (action === "delete") {
    const removed = deleteRuntimeCredential(id);
    return ok({ deleted: removed });
  }

  if (action === "test") {
    const parsed = testSchema.safeParse(body);
    if (!parsed.success) return jsonProblem(400, "Invalid request", "endpoint must be a string");
    const endpoint = (parsed.data.endpoint ?? "").trim() || agent.runtime.endpoint || "";
    if (!endpoint) {
      return jsonProblem(400, "No runtime endpoint", "Configure the agent runtime endpoint first (or pass endpoint in the request)");
    }
    const cred = getRuntimeCredential(id);
    const result = await probeRuntimeEndpoint(endpoint, cred?.secret);
    recordVaultTest(id, result);
    return ok({ lastTest: result });
  }

  return jsonProblem(400, "Unknown action", "Use store, test or delete");
}
