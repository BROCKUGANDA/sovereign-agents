import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getAdapter } from "@/lib/metaverse/adapters";

export const dynamic = "force-dynamic";

/**
 * Real adapter reachability check for a metaverse destination.
 * GET /api/metaverse/adapters?platformId=pf-decentraland
 * Makes an actual HTTP request to the platform's API (e.g. Catalyst /about)
 * and reports the honest result. Never fabricates connectivity.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const platformId = searchParams.get("platformId") ?? "";
  const platform = db.platforms.find((p) => p.id === platformId);
  if (!platform) {
    return NextResponse.json({ error: "Platform not found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const adapter = getAdapter(platform.id, platform.name);
  const started = Date.now();
  try {
    const session = await adapter.authenticate();
    return NextResponse.json(
      {
        platformId: platform.id,
        platform: platform.name,
        authenticated: session.authenticated,
        detail: session.detail ?? null,
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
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
        latencyMs: Date.now() - started,
        checkedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
