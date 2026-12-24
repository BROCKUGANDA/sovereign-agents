import { NextResponse } from "next/server";
import { getPlatformsWithStatus } from "@/lib/metaverse/status";

export const dynamic = "force-dynamic";

/** Destination catalog with live adapter metadata and a cached (20s) real HTTP probe. */
export async function GET() {
  const platforms = await getPlatformsWithStatus();
  return NextResponse.json(
    { platforms, generatedAt: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } }
  );
}
