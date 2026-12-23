import { NextResponse } from "next/server";
import { ARENA_CHALLENGES } from "@/lib/arena-core";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** GET /api/arena/challenges?world= — executable challenge catalogue with usage counts. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const world = searchParams.get("world");
  const list = (world ? ARENA_CHALLENGES.filter((c) => c.world === world) : ARENA_CHALLENGES).map((c) => {
    const runs = (db.arenaMatches ?? []).filter((m) => m.challengeId === c.id);
    const best = runs.length ? Math.max(...runs.flatMap((m) => [m.scores.a, m.scores.b])) : 0;
    return { ...c, runs: runs.length, bestScore: best };
  });
  return NextResponse.json({ challenges: list }, { headers: { "Cache-Control": "no-store" } });
}
