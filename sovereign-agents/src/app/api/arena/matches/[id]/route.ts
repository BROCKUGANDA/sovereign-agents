import { NextResponse } from "next/server";
import { getMatch } from "@/lib/arena";
import { jsonProblem } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/** GET /api/arena/matches/[id] — full match record incl. step-by-step event replay. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) return jsonProblem(400, "Invalid match id");
  const match = getMatch(id);
  if (!match) return jsonProblem(404, "Match not found");
  return NextResponse.json({ match }, { headers: { "Cache-Control": "no-store" } });
}
