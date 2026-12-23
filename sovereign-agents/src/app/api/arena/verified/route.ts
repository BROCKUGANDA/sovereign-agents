import { NextResponse } from "next/server";
import { getSession, parseWithSchema, jsonProblem } from "@/lib/api-utils";
import { z } from "zod";
import { runVerifiedArena } from "@/lib/arena/verified";
import { RuntimeConfigError } from "@/lib/arena/runtime";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const schema = z.object({
  mode: z.enum(["coding_challenge", "strategy_duel"]).default("coding_challenge"),
  agentAId: z.string().min(1).max(64),
  agentBId: z.string().min(1).max(64),
  challengeId: z.string().max(64).optional(),
});

/**
 * POST /api/arena/verified — run a real runtime-executed Arena match.
 *
 * Requires a connected runtime (with credentials in the encrypted vault or
 * PLATFORM_LLM_API_KEY in the environment) and an active execution grant for
 * every participant. Simulated matches must use /api/arena/matches instead.
 */
export async function POST(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to launch a verified runtime match");
  const parsed = await parseWithSchema(req, schema, 16 * 1024);
  if (!parsed.ok) return parsed.response;
  try {
    const result = await runVerifiedArena({
      mode: parsed.body.mode,
      agentAId: parsed.body.agentAId,
      agentBId: parsed.body.agentBId,
      challengeId: parsed.body.challengeId,
      actor: session.address,
    });
    return NextResponse.json(result, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof RuntimeConfigError) {
      return jsonProblem(e.status, "Verified execution rejected", e.message, { code: e.code });
    }
    return jsonProblem(500, "Verified execution failed", e instanceof Error ? e.message : String(e));
  }
}
