/**
 * Built-in OTLP/HTTP (JSON) collector.
 *
 * The app's OpenTelemetry SDK exports spans to `/api/otlp/v1/traces` (set
 * OTEL_EXPORTER_OTLP_ENDPOINT=<origin>/api/otlp and
 * OTEL_EXPORTER_OTLP_PROTOCOL=http/json). Spans are normalized and kept in a
 * bounded in-memory ring buffer; when Postgres is configured they are also
 * appended to `otlp_spans`. Diagnostics are exposed at GET /api/otlp/status.
 */
import { getPool } from "@/lib/pg";

export interface CollectedSpan {
  traceId: string;
  spanId: string;
  name: string;
  service: string;
  kind: number;
  statusCode: number;
  startTimeUnixNano: string;
  endTimeUnixNano: string;
  durationMs: number;
  attributes: Record<string, string | number | boolean>;
  receivedAt: string;
}

export interface CollectorSnapshot {
  enabled: boolean;
  endpoint: string;
  protocol: string;
  totalBatches: number;
  totalSpans: number;
  rejectedBatches: number;
  errorSpans: number;
  lastReceivedAt: string | null;
  services: string[];
  avgDurationMs: number;
  recent: CollectedSpan[];
}

const MAX_SPANS = 500;
const g = globalThis as unknown as {
  __SA_OTLP__?: {
    spans: CollectedSpan[];
    totalBatches: number;
    totalSpans: number;
    rejectedBatches: number;
    lastReceivedAt: string | null;
  };
};

function store() {
  return (g.__SA_OTLP__ ??= {
    spans: [],
    totalBatches: 0,
    totalSpans: 0,
    rejectedBatches: 0,
    lastReceivedAt: null,
  });
}

function attrsToRecord(attributes: unknown): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!Array.isArray(attributes)) return out;
  for (const entry of attributes) {
    if (!entry || typeof entry !== "object") continue;
    const keyVal = entry as { key?: unknown; value?: Record<string, unknown> };
    if (typeof keyVal.key !== "string" || !keyVal.value || typeof keyVal.value !== "object") continue;
    const v = keyVal.value;
    const val =
      typeof v.stringValue === "string" ? v.stringValue :
      typeof v.boolValue === "boolean" ? v.boolValue :
      typeof v.intValue === "number" ? v.intValue :
      typeof v.intValue === "string" && /^-?\d+$/.test(v.intValue) ? Number(v.intValue) :
      typeof v.doubleValue === "number" ? v.doubleValue :
      undefined;
    if (val !== undefined) out[keyVal.key] = val;
  }
  return out;
}

interface OtlpSpan {
  traceId?: unknown;
  spanId?: unknown;
  name?: unknown;
  kind?: unknown;
  startTimeUnixNano?: unknown;
  endTimeUnixNano?: unknown;
  attributes?: unknown;
  status?: { code?: unknown; message?: unknown };
}

interface OtlpScopeSpans {
  scope?: { name?: unknown; attributes?: unknown };
  spans?: OtlpSpan[];
}

interface OtlpResourceSpans {
  resource?: { attributes?: unknown };
  scopeSpans?: OtlpScopeSpans[];
}

export function parseOtlpTraces(payload: unknown): CollectedSpan[] {
  if (!payload || typeof payload !== "object") throw new Error("OTLP payload must be a JSON object");
  const root = payload as { resourceSpans?: unknown };
  if (root.resourceSpans !== undefined && !Array.isArray(root.resourceSpans)) {
    throw new Error("resourceSpans must be an array");
  }
  const out: CollectedSpan[] = [];
  const now = new Date().toISOString();
  for (const rs of (root.resourceSpans as OtlpResourceSpans[] | undefined) ?? []) {
    const resAttrs = attrsToRecord(rs?.resource?.attributes);
    const service = typeof resAttrs["service.name"] === "string" ? (resAttrs["service.name"] as string) : "unknown";
    for (const ss of rs?.scopeSpans ?? []) {
      for (const sp of ss?.spans ?? []) {
        if (!sp || typeof sp !== "object") continue;
        const start = String(sp.startTimeUnixNano ?? "0");
        const end = String(sp.endTimeUnixNano ?? start);
        const startNum = Number(start);
        const endNum = Number(end);
        const durationMs = Number.isFinite(startNum) && Number.isFinite(endNum) && endNum >= startNum ? Math.round((endNum - startNum) / 1e6 * 1000) / 1000 : 0;
        const attrs = attrsToRecord(sp.attributes);
        out.push({
          traceId: String(sp.traceId ?? ""),
          spanId: String(sp.spanId ?? ""),
          name: String(sp.name ?? "span"),
          service,
          kind: typeof sp.kind === "number" ? sp.kind : 0,
          statusCode: typeof sp.status?.code === "number" ? sp.status.code : 0,
          startTimeUnixNano: start,
          endTimeUnixNano: end,
          durationMs,
          attributes: attrs,
          receivedAt: now,
        });
      }
    }
  }
  return out;
}

async function persistSpans(spans: CollectedSpan[]): Promise<void> {
  const pool = getPool();
  if (!pool) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS otlp_spans (
        id BIGSERIAL PRIMARY KEY,
        trace_id TEXT NOT NULL,
        span_id TEXT NOT NULL,
        service TEXT NOT NULL,
        name TEXT NOT NULL,
        duration_ms DOUBLE PRECISION NOT NULL,
        status_code INTEGER NOT NULL,
        attributes JSONB NOT NULL,
        start_time TIMESTAMPTZ NOT NULL,
        received_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    for (const span of spans.slice(0, 200)) {
      const startMs = Number(BigInt(span.startTimeUnixNano || "0") / 1_000_000n);
      const startIso = Number.isFinite(startMs) && startMs > 0 ? new Date(startMs).toISOString() : new Date().toISOString();
      await pool.query(
        `INSERT INTO otlp_spans (trace_id, span_id, service, name, duration_ms, status_code, attributes, start_time)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [span.traceId, span.spanId, span.service, span.name, span.durationMs, span.statusCode, JSON.stringify(span.attributes), startIso]
      );
    }
  } catch {
    /* collector keeps working in memory if persistence fails */
  }
}

export function recordOtlpTraces(payload: unknown): { accepted: number; rejected: number } {
  const s = store();
  try {
    const spans = parseOtlpTraces(payload);
    s.totalBatches += 1;
    s.totalSpans += spans.length;
    s.lastReceivedAt = new Date().toISOString();
    s.spans = [...spans, ...s.spans].slice(0, MAX_SPANS);
    void persistSpans(spans);
    return { accepted: spans.length, rejected: 0 };
  } catch (e) {
    s.rejectedBatches += 1;
    throw e;
  }
}

export function otlpEndpoint(): string {
  return process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT || process.env.OTEL_EXPORTER_OTLP_ENDPOINT || "";
}

export function collectorSnapshot(): CollectorSnapshot {
  const s = store();
  const durations = s.spans.map((x) => x.durationMs).filter((n) => Number.isFinite(n));
  return {
    enabled: !!otlpEndpoint(),
    endpoint: otlpEndpoint(),
    protocol: process.env.OTEL_EXPORTER_OTLP_TRACES_PROTOCOL || process.env.OTEL_EXPORTER_OTLP_PROTOCOL || "http/protobuf",
    totalBatches: s.totalBatches,
    totalSpans: s.totalSpans,
    rejectedBatches: s.rejectedBatches,
    errorSpans: s.spans.filter((x) => x.statusCode === 2).length,
    lastReceivedAt: s.lastReceivedAt,
    services: [...new Set(s.spans.map((x) => x.service))],
    avgDurationMs: durations.length ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 1000) / 1000 : 0,
    recent: s.spans.slice(0, 25),
  };
}

export function resetCollectorForTests(): void {
  g.__SA_OTLP__ = undefined;
}
