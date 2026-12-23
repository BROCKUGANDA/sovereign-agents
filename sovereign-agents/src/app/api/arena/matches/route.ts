import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession, jsonProblem, ok } from "@/lib/api-utils";
import { runMatch } from "@/lib/arena";
import { z } from "zod";

export const dynamic = "force-dynamic";

const matchSchema = z.object({
  agentAId: z.string().min(1).max(64),
  agentBId: z.string().max(64).nullable().optional(),
  world: z.string().min(1).max(32),
  challengeId: z.string().max(64).optional(),
  seed: z.string().max(64).optional(),
  mode: z.enum(["duel", "practice", "tournament"]).optional(),
});

/** GET /api/arena/matches?world=&agentId=&limit= */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const world = searchParams.get("world");
  const agentId = searchParams.get("agentId");
  const rawLimit = Number(searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 200) : 50;
  let list = db.arenaMatches ?? [];
  if (world) list = list.filter((m) => m.world === world);
  if (agentId) list = list.filter((m) => m.agentAId === agentId || m.agentBId === agentId);
  return ok({ matches: list.slice(0, limit) });
}

/**
 * POST /api/arena/matches — run a deterministic Arena simulation.
 * Requires a wallet session, and the session wallet must own agentAId.
 * Body: { agentAId, agentBId?, world, challengeId?, seed? }
 */
export async function POST(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to run an Arena match");
  const json = await req.json().catch(() => null);
  const parsed = matchSchema.safeParse(json);
  if (!parsed.success) return jsonProblem(400, "Invalid match request", parsed.error.issues.map((i) => i.message).join("; "));
  const body = parsed.data;
  const agentA = db.agents.find((a) => a.id === body.agentAId);
  if (!agentA) return jsonProblem(404, "Agent not found");
  if (agentA.owner.toLowerCase() !== session.address.toLowerCase()) {
    return jsonProblem(403, "Not the owner", "Only the owner of the agent can enter it into the Arena");
  }
  const result = runMatch({
    agentAId: body.agentAId,
    agentBId: body.agentBId ?? null,
    worldId: body.world,
    challengeId: body.challengeId,
    seed: body.seed,
    mode: body.mode,
    actor: session.address,
  });
  if (!result.ok || !result.match) return jsonProblem(result.status ?? 400, result.error ?? "Match failed");
  return NextResponse.json({ match: result.match, challenge: result.challenge ?? null }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
