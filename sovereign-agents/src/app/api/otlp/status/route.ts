import { NextResponse } from "next/server";
import { collectorSnapshot } from "@/lib/telemetry/collector";

export const dynamic = "force-dynamic";

/** GET /api/otlp/status — OTLP collector health, counters and recent spans. */
export async function GET() {
  return NextResponse.json(
    { collector: collectorSnapshot(), generatedAt: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } }
  );
}
