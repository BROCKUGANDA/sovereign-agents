import { NextResponse } from "next/server";
import { leaderboard } from "@/lib/arena";
import { leagueForRating } from "@/lib/arena-core";

export const dynamic = "force-dynamic";

/**
 * GET /api/arena/leaderboard?world=
 * Verified runtime matches only. If a world has no verified results yet, the
 * legacy exhibition simulation ladder is returned flagged `exhibitionOnly`.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const world = searchParams.get("world") ?? undefined;
  const rows = leaderboard(world).map((r, i) => ({
    position: i + 1,
    ...r,
    league: leagueForRating(r.rating).name,
  }));
  const exhibitionOnly = rows.length > 0 && rows.every((r) => r.exhibitionOnly);
  return NextResponse.json(
    { leaderboard: rows, world: world ?? "all", verified: !exhibitionOnly, exhibitionOnly },
    { headers: { "Cache-Control": "no-store" } }
  );
}
