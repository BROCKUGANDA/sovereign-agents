import { NextResponse } from "next/server";
import { db, getPlatforms, platformStats } from "@/lib/db";
import { getAdapterStatuses } from "@/lib/metaverse/status";
import { collectorSnapshot } from "@/lib/telemetry/collector";

export const dynamic = "force-dynamic";

/** Platform metrics — feeds admin health panels and external monitors. */
export async function GET() {
  const platforms = getPlatforms();
  const statuses = await getAdapterStatuses().catch(() => ({}));
  const reachable = Object.values(statuses).filter((s) => s.authenticated);
  const latencies = reachable.map((s) => s.latencyMs);
  const activeListings = db.listings.filter((l) => l.status === "active");
  const sales = db.activity.filter((a) => a.type === "sale");
  const last24h = db.activity.filter((a) => Date.now() - +new Date(a.at) < 86_400_000);
  const onlineDeployments = db.deployments.filter((d) => d.status === "live");
  return NextResponse.json(
    {
      platform: platformStats(),
      exchange: {
        activeListings: activeListings.length,
        auctions: activeListings.filter((l) => l.type === "auction").length,
        topOfferEth: Math.max(0, ...activeListings.map((l) => l.topOfferEth ?? 0)),
        salesTotal: sales.length,
        salesVolumeEth: Math.round(sales.reduce((s, x) => s + (x.amountEth ?? 0), 0) * 100) / 100,
      },
      activity: {
        last24h: last24h.length,
        eventsPerHour: Math.round((last24h.length / 24) * 10) / 10,
      },
      network: {
        platforms: platforms.length,
        connectedPlatforms: reachable.length,
        liveDeployments: onlineDeployments.length,
        avgLatencyMs: latencies.length ? Math.round(latencies.reduce((s, x) => s + x, 0) / latencies.length) : 0,
      },
      community: {
        reviews: db.reviews.length,
        avgRating: db.reviews.length
          ? Math.round((db.reviews.reduce((s, r) => s + r.rating, 0) / db.reviews.length) * 10) / 10
          : 0,
        openQuestions: db.questions.filter((q) => !q.answer).length,
      },
      ops: {
        pendingModeration: db.moderation.filter((m) => m.status === "pending").length,
        activeFlags: db.featureFlags.filter((f) => f.enabled).length,
        apiKeys: db.apiKeys.filter((k) => !k.revoked).length,
      },
      telemetry: collectorSnapshot(),
      generatedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
