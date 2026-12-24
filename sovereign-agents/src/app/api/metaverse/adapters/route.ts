import { NextResponse } from "next/server";
import { getPlatform } from "@/lib/db";
import { adapterInfo, getAdapter } from "@/lib/metaverse/adapters";
import { getAdapterStatus } from "@/lib/metaverse/status";

export const dynamic = "force-dynamic";

/**
 * Real adapter reachability check for a metaverse destination.
 * GET /api/metaverse/adapters?platformId=pf-decentraland[&force=1]
 * Makes an actual HTTP request to the platform's API (e.g. Catalyst /about)
 * and reports the honest result. Never fabricates connectivity.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const platformId = searchParams.get("platformId") ?? "";
  const force = searchParams.get("force") === "1" || searchParams.get("force") === "true";
  const platform = getPlatform(platformId);
  if (!platform) {
    return NextResponse.json({ error: "Platform not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const adapter = getAdapter(platform.id, platform.name);
  const info = adapterInfo(platform.id);
  try {
    const status = await getAdapterStatus(platform.id, { force });
    if (!status) {
      return NextResponse.json({ error: "Platform not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json(
      {
        platformId: platform.id,
        platform: platform.name,
        authenticated: status.authenticated,
        detail: status.detail,
        latencyMs: status.latencyMs,
        checkedAt: status.checkedAt,
        adapter: info,
        adapterName: adapter.name,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return NextResponse.json(
      {
        platformId: platform.id,
        platform: platform.name,
        authenticated: false,
        detail: e instanceof Error ? e.message : String(e),
        latencyMs: 0,
        checkedAt: new Date().toISOString(),
        adapter: info,
        adapterName: adapter.name,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
