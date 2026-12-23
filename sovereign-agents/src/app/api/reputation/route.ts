import { NextResponse } from "next/server";
import { reputationLeaderboard, REPUTATION_VERSION, REPUTATION_WEIGHTS } from "@/lib/reputation";

export const dynamic = "force-dynamic";

/** GET /api/reputation?limit= — deterministic reputation leaderboard. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const raw = Number(searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(raw) && raw > 0 ? Math.min(Math.floor(raw), 200) : 50;
  const leaderboard = reputationLeaderboard(limit);
  return NextResponse.json(
    {
      leaderboard,
      algorithm: { version: REPUTATION_VERSION, weights: REPUTATION_WEIGHTS },
      generatedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
