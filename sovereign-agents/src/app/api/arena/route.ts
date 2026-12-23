import { NextResponse } from "next/server";
import { arenaOverview } from "@/lib/arena";
import { VERIFIED_CHALLENGES, evaluatorIdentity } from "@/lib/arena/verified";

export const dynamic = "force-dynamic";

/** GET /api/arena — Arena overview: worlds, totals, challenges, leaderboard, credentials, verified runtime catalog. */
export async function GET() {
  const overview = arenaOverview();
  const ev = evaluatorIdentity();
  return NextResponse.json(
    {
      ...overview,
      totals: { ...overview.totals, verifiedChallenges: VERIFIED_CHALLENGES.length },
      verifiedChallenges: VERIFIED_CHALLENGES.map((c) => ({ id: c.id, version: c.version, world: c.world, capabilityId: c.capabilityId, title: c.title, category: c.category, difficulty: c.difficulty, description: c.description, timeoutMs: c.timeoutMs, tests: c.tests.length })),
      evaluator: { id: ev.id, publicKey: ev.publicKeyPem },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
