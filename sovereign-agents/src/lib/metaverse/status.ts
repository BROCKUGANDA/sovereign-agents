/**
 * Live adapter status: runs each destination adapter's `authenticate()` (a real
 * HTTP probe against the platform's documented public API) and caches the
 * result briefly so pages, APIs and the admin console show measured reachability
 * and latency instead of fabricated numbers.
 */
import { getPlatforms, getPlatform } from "@/lib/db";
import { getAdapter } from "./adapters";
import type { Platform } from "@/lib/types";

export interface AdapterStatus {
  platformId: string;
  authenticated: boolean;
  detail: string | null;
  latencyMs: number;
  checkedAt: string;
}

const g = globalThis as unknown as {
  __SA_ADAPTER_STATUS__?: Record<string, { at: number; data: AdapterStatus }>;
};

const STATUS_TTL_MS = 20_000;

async function probe(platformId: string, name: string): Promise<AdapterStatus> {
  const adapter = getAdapter(platformId, name);
  const started = Date.now();
  try {
    const session = await adapter.authenticate();
    return {
      platformId,
      authenticated: session.authenticated,
      detail: session.detail ?? null,
      latencyMs: Date.now() - started,
      checkedAt: new Date().toISOString(),
    };
  } catch (e) {
    return {
      platformId,
      authenticated: false,
      detail: e instanceof Error ? e.message : String(e),
      latencyMs: Date.now() - started,
      checkedAt: new Date().toISOString(),
    };
  }
}

/** Probe one destination (cached for 20s unless forced). */
export async function getAdapterStatus(platformId: string, opts: { force?: boolean } = {}): Promise<AdapterStatus | null> {
  const platform = getPlatform(platformId);
  if (!platform) return null;
  const now = Date.now();
  const cached = g.__SA_ADAPTER_STATUS__?.[platformId];
  if (!opts.force && cached && now - cached.at < STATUS_TTL_MS) return cached.data;
  const data = await probe(platformId, platform.name);
  g.__SA_ADAPTER_STATUS__ = { ...(g.__SA_ADAPTER_STATUS__ ?? {}), [platformId]: { at: now, data } };
  return data;
}

/** Probe every registered destination in parallel (cached for 20s unless forced). */
export async function getAdapterStatuses(force = false): Promise<Record<string, AdapterStatus>> {
  const platforms = getPlatforms();
  const entries = await Promise.all(
    platforms.map(async (p) => [p.id, await getAdapterStatus(p.id, { force })] as const)
  );
  const out: Record<string, AdapterStatus> = {};
  for (const [id, status] of entries) if (status) out[id] = status;
  return out;
}

/** Effective catalog status from the latest live probe. */
export function platformStatus(p: Platform): Platform["status"] {
  if (!p.live) return p.status;
  if (p.live.authenticated) return "connected";
  return p.status === "coming" ? "coming" : "available";
}

/** Platforms with their latest live probe merged in (status + measured latency). */
export async function getPlatformsWithStatus(force = false): Promise<Platform[]> {
  const platforms = getPlatforms();
  const statuses = await getAdapterStatuses(force);
  return platforms.map((p) => {
    const live = statuses[p.id];
    if (!live) return p;
    const next = { ...p, live };
    return {
      ...next,
      status: platformStatus(next),
      latencyMs: live.authenticated ? live.latencyMs : 0,
    };
  });
}

/**
 * Non-blocking variant for server-rendered pages: returns cached probes
 * immediately and warms stale statuses in the background. Keeps TTFB low on a
 * cold cache without fabricating live values.
 */
export function getPlatformsWithStatusFast(): Platform[] {
  const platforms = getPlatforms();
  const now = Date.now();
  const cache = g.__SA_ADAPTER_STATUS__ ?? {};
  const stale = platforms.some((p) => {
    const c = cache[p.id];
    return !c || now - c.at >= STATUS_TTL_MS;
  });
  if (stale) void getAdapterStatuses().catch(() => {});
  return platforms.map((p) => {
    const cached = cache[p.id];
    if (!cached) return p;
    const next = { ...p, live: cached.data };
    return {
      ...next,
      status: platformStatus(next),
      latencyMs: cached.data.authenticated ? cached.data.latencyMs : 0,
    };
  });
}
