/**
 * Redis (Render Key Value / Valkey) support for shared caches:
 *   - SIWE nonces (single-use, TTL 5 minutes)
 *   - distributed sliding-window rate limiter
 *   - short-lived API cache
 *
 * Falls back to in-process memory when REDIS_URL is not configured so local
 * development and unit tests work without Redis.
 */
import { Redis } from "ioredis";

const g = globalThis as unknown as {
  __SOVEREIGN_REDIS__?: Redis | null;
  __SOVEREIGN_REDIS_ERR__?: string | null;
};

export function redisUrl(): string | null {
  const url = process.env.REDIS_URL;
  return url && url.trim() ? url.trim() : null;
}

export function isRedisEnabled(): boolean {
  return redisUrl() !== null;
}

export function getRedis(): Redis | null {
  if (!isRedisEnabled()) return null;
  if (g.__SOVEREIGN_REDIS__ !== undefined) return g.__SOVEREIGN_REDIS__;
  try {
    const client = new Redis(redisUrl()!, {
      maxRetriesPerRequest: 2,
      // Commands issued before the socket is ready wait for the connection instead of failing.
      enableOfflineQueue: true,
      connectTimeout: 5000,
      lazyConnect: false,
      retryStrategy: (times) => Math.min(times * 200, 2000),
    });
    client.on("error", (err) => {
      g.__SOVEREIGN_REDIS_ERR__ = err instanceof Error ? err.message : String(err);
    });
    g.__SOVEREIGN_REDIS__ = client;
    return client;
  } catch {
    g.__SOVEREIGN_REDIS__ = null;
    return null;
  }
}

/* ── nonces ───────────────────────────────────────────── */

export async function redisIssueNonce(nonce: string, ttlSec: number): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    await r.set(`sa:nonce:${nonce}`, "1", "EX", ttlSec, "NX");
    return true;
  } catch {
    return false;
  }
}

/** Atomically consume a nonce. Returns true when it existed and was deleted. */
export async function redisConsumeNonce(nonce: string): Promise<boolean | null> {
  const r = getRedis();
  if (!r) return null;
  try {
    const deleted = await r.del(`sa:nonce:${nonce}`);
    return deleted > 0;
  } catch {
    return null;
  }
}

/* ── distributed rate limiter (sorted-set sliding window) ── */

export async function redisRateLimit(key: string, limit: number, windowMs: number): Promise<{ ok: boolean; remaining: number; retryAfterSec: number } | null> {
  const r = getRedis();
  // Only use Redis in the request hot path when the socket is already connected.
  if (!r || r.status !== "ready") return null;
  try {
    const now = Date.now();
    const redisKey = `sa:rl:${key}`;
    const member = `${now}-${Math.random().toString(36).slice(2, 10)}`;
    const pipeline = r.multi();
    pipeline.zremrangebyscore(redisKey, 0, now - windowMs);
    pipeline.zadd(redisKey, now, member);
    pipeline.zcard(redisKey);
    pipeline.pexpire(redisKey, windowMs + 1000);
    pipeline.zrange(redisKey, 0, 0, "WITHSCORES");
    const results = await pipeline.exec();
    const count = Number(results?.[2]?.[1] ?? 0);
    if (count > limit) {
      // remove the probe entry so rejected attempts don't extend the lock
      await r.zrem(redisKey, member);
      const oldestRange = (results?.[4]?.[1] ?? []) as string[];
      const oldest = Number(oldestRange[1] ?? now);
      return { ok: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)) };
    }
    return { ok: true, remaining: Math.max(0, limit - count), retryAfterSec: 0 };
  } catch {
    return null;
  }
}

/* ── simple JSON cache ───────────────────────────────── */

export async function cacheGet<T>(key: string): Promise<T | null> {
  const r = getRedis();
  if (!r) return null;
  try {
    const raw = await r.get(`sa:cache:${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSec = 30): Promise<void> {
  const r = getRedis();
  if (!r) return;
  try {
    await r.set(`sa:cache:${key}`, JSON.stringify(value), "EX", ttlSec);
  } catch {
    /* cache is best-effort */
  }
}

export async function cacheDelPrefix(prefix: string): Promise<void> {
  const r = getRedis();
  if (!r) return;
  try {
    const keys = await r.keys(`sa:cache:${prefix}*`);
    if (keys.length) await r.del(...keys);
  } catch {
    /* best-effort */
  }
}

/** Health probe for /api/health. */
export async function redisHealth(): Promise<{ enabled: boolean; ok: boolean; latencyMs?: number; error?: string }> {
  const r = getRedis();
  if (!r) return { enabled: false, ok: false };
  const start = Date.now();
  try {
    const pong = await r.ping();
    return { enabled: true, ok: pong === "PONG", latencyMs: Date.now() - start };
  } catch (e) {
    return { enabled: true, ok: false, error: g.__SOVEREIGN_REDIS_ERR__ ?? (e instanceof Error ? e.message : String(e)) };
  }
}

export async function closeRedis(): Promise<void> {
  const r = g.__SOVEREIGN_REDIS__;
  g.__SOVEREIGN_REDIS__ = undefined;
  if (r) {
    try {
      await r.quit();
    } catch {
      r.disconnect();
    }
  }
}
