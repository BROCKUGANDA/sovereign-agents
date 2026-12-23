import { NextResponse } from "next/server";
import { recordOtlpTraces } from "@/lib/telemetry/collector";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 15;

/**
 * OTLP/HTTP JSON trace receiver.
 * Configure the SDK with OTEL_EXPORTER_OTLP_ENDPOINT=<origin>/api/otlp and
 * OTEL_EXPORTER_OTLP_PROTOCOL=http/json (the app does this by default when no
 * external collector endpoint is configured).
 */
export async function POST(req: Request) {
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return NextResponse.json(
      { error: "Unsupported OTLP encoding", detail: "This collector accepts OTLP/HTTP JSON (Content-Type: application/json)." },
      { status: 415, headers: { "Cache-Control": "no-store" } }
    );
  }
  const raw = await req.text();
  if (raw.length > 2_000_000) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw || "{}");
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  try {
    const result = recordOtlpTraces(payload);
    return NextResponse.json(
      { accepted: result.accepted, rejected: result.rejected },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return NextResponse.json(
      { error: "Invalid OTLP traces payload", detail: e instanceof Error ? e.message : String(e) },
      { status: 400 }
    );
  }
}
