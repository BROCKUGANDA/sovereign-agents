import { NextResponse } from "next/server";
import { db, platformStats } from "@/lib/db";

export const dynamic = "force-dynamic";

const startedAt = Date.now();

/** Liveness/readiness probe for load balancers and uptime monitors. */
export async function GET() {
  const mem = process.memoryUsage();
  return NextResponse.json(
    {
      status: "ok",
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      version: "2.0.0",
      timestamp: new Date().toISOString(),
      node: process.version,
      memory: {
        heapUsedMb: Math.round(mem.heapUsed / 1048576),
        rssMb: Math.round(mem.rss / 1048576),
      },
      data: {
        agents: db.agents.length,
        listings: db.listings.length,
        collections: db.collections.length,
        creators: db.creators.length,
        reviews: db.reviews.length,
        questions: db.questions.length,
        deployments: db.deployments.length,
        pendingModeration: db.moderation.filter((m) => m.status === "pending").length,
      },
      platform: platformStats(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
