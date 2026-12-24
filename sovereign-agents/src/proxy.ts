import { NextRequest, NextResponse } from "next/server";
import {
  corsHeaders,
  detectAttack,
  getClientIp,
  isMutation,
  jsonProblem,
  originAllowed,
  rateLimit,
} from "@/lib/security";
import { redisRateLimit } from "@/lib/redis";

/**
 * Sovereign Agents — OWASP-aligned edge proxy (Next.js 16 convention,
 * formerly `middleware.ts`).
 *
 * A01 Broken Access Control  → CSRF origin enforcement on mutations
 * A03 Injection             → WAF-lite pattern blocking, path traversal, null bytes
 * A04 Unrestricted Resource → per-IP sliding-window rate limits + payload caps
 * A05 Misconfiguration      → security headers, method allowlist, no API caching
 * A09 Logging Failures      → request-id tracing on every response
 */

const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]);

/** Rate-limit tiers: [requests, window ms] */
const TIERS = {
  apiRead: [240, 60_000] as const,
  apiWrite: [60, 60_000] as const,
  page: [600, 60_000] as const,
};

const MAX_URL_LENGTH = 2048;
const MAX_API_BODY_BYTES = 256 * 1024; // middleware-level guard (routes enforce tighter limits)

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-DNS-Prefetch-Control": "on",
  "X-Permitted-Cross-Domain-Policies": "none",
};

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const method = req.method.toUpperCase();
  const isApi = pathname.startsWith("/api");
  const requestId = crypto.randomUUID();

  /* 1 ── A03: block attack patterns in path/query */
  const attack = detectAttack(pathname + search);
  if (attack) {
    return withHeaders(
      jsonProblem(403, "Forbidden", `Request rejected: ${attack}`),
      requestId
    );
  }

  /* 2 ── A05: HTTP method allowlist */
  if (!ALLOWED_METHODS.has(method)) {
    return withHeaders(
      jsonProblem(405, "Method not allowed", `${method} is not supported`),
      requestId,
      { Allow: [...ALLOWED_METHODS].join(", ") }
    );
  }

  /* 3 ── URL length guard */
  if (req.url.length > MAX_URL_LENGTH) {
    return withHeaders(jsonProblem(414, "URI too long", undefined), requestId);
  }

  /* 4 ── A01: CSRF — cross-site mutating requests are rejected */
  if (isApi && isMutation(method) && !originAllowed(req)) {
    return withHeaders(
      jsonProblem(403, "Cross-site request blocked", "Origin does not match host"),
      requestId
    );
  }

  /* 5 ── CORS preflight for the API surface */
  if (isApi && method === "OPTIONS") {
    return withHeaders(new NextResponse(null, { status: 204 }), requestId, corsHeaders(req));
  }

  /* 6 ── A04: payload size guard for API mutations */
  if (isApi && isMutation(method)) {
    const declared = Number(req.headers.get("content-length") ?? "0");
    if (declared > MAX_API_BODY_BYTES) {
      return withHeaders(
        jsonProblem(413, "Payload too large", `Body exceeds ${MAX_API_BODY_BYTES} bytes`),
        requestId
      );
    }
  }

  /* 7 ── A04: per-IP sliding-window rate limits (Redis-backed when connected, in-process fallback) */
  const ip = getClientIp(req);
  const [limit, window] = isApi ? (isMutation(method) ? TIERS.apiWrite : TIERS.apiRead) : TIERS.page;
  const bucketKey = `${ip}:${isApi ? (isMutation(method) ? "api:write" : "api:read") : "page"}`;
  const rl = (await redisRateLimit(bucketKey, limit, window).catch(() => null)) ?? rateLimit(bucketKey, limit, window);
  if (!rl.ok) {
    return withHeaders(
      jsonProblem(429, "Too many requests", `Rate limit exceeded. Retry in ${rl.retryAfterSec}s`, {
        "retry-after": rl.retryAfterSec,
      }),
      requestId,
      { "Retry-After": String(rl.retryAfterSec) }
    );
  }

  /* 8 ── Forward the request id so API routes can echo it */
  const headers = new Headers(req.headers);
  headers.set("x-request-id", requestId);
  const response = NextResponse.next({ request: { headers } });

  /* 9 ── Traceability + hardening headers on every response */
  response.headers.set("x-request-id", requestId);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) response.headers.set(k, v);
  if (isApi) {
    response.headers.set("X-RateLimit-Limit", String(limit));
    response.headers.set("X-RateLimit-Remaining", String(rl.remaining));
    for (const [k, v] of Object.entries(corsHeaders(req))) response.headers.set(k, v);
  }
  return response;
}

function withHeaders(res: Response, requestId: string, extra?: Record<string, string>) {
  res.headers.set("x-request-id", requestId);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  if (extra) for (const [k, v] of Object.entries(extra)) res.headers.set(k, v);
  return res;
}

// Static brand assets are excluded: they are immutable SVGs that must never be
// rate-limited or WAF-scanned. The UI renders them inline from
// src/components/ui/brand-logos.tsx; these files remain for external references.
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|logos/|wallets/).*)"],
};
