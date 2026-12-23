import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession, jsonProblem, ok } from "@/lib/api-utils";
import { runTournament } from "@/lib/arena";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().max(80).optional(),
  world: z.string().min(1).max(32),
  agentIds: z.array(z.string().min(1).max(64)).min(2).max(8),
});

/** GET /api/arena/tournaments — list completed tournaments with brackets. */
export async function GET() {
  return ok({ tournaments: db.arenaTournaments ?? [] });
}

/**
 * POST /api/arena/tournaments — run a knockout tournament between 2–8 agents.
 * Requires a wallet session that owns every entered agent.
 */
export async function POST(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to run a tournament");
  const json = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) return jsonProblem(400, "Invalid tournament request", parsed.error.issues.map((i) => i.message).join("; "));
  const { name, world, agentIds } = parsed.data;
  for (const id of new Set(agentIds)) {
    const a = db.agents.find((x) => x.id === id);
    if (!a) return jsonProblem(404, "Agent not found", `Agent ${id} does not exist`);
    if (a.owner.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the owner", `You must own ${a.name} to enter it`);
    }
  }
  const result = runTournament({ name, worldId: world, agentIds, actor: session.address });
  if (!result.ok) return jsonProblem(result.status ?? 400, result.error);
  return NextResponse.json({ tournament: result.tournament }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
