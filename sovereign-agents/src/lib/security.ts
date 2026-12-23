/**
 * OWASP-aligned security primitives shared by middleware and API routes.
 * Pure functions only — safe for the edge runtime.
 */

/* ── RFC 7807 problem+json errors ─────────────────────────── */

export const PROBLEM_TYPE_BASE = "https://agents.aiazimara.com/problems";

export function jsonProblem(
  status: number,
  title: string,
  detail?: string,
  extra?: Record<string, unknown>
): Response {
  return new Response(
    JSON.stringify({
      type: `${PROBLEM_TYPE_BASE}/${title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")}`,
      title,
      status,
      ...(detail ? { detail } : {}),
      ...(extra ?? {}),
    }),
    {
      status,
      headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store" },
    }
  );
}

/* ── client identity ──────────────────────────────────────── */

export function getClientIp(req: Request): string {
  const h = req.headers;
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    "127.0.0.1"
  );
}

/* ── sliding-window rate limiter (per server instance) ────── */

interface Bucket {
  hits: number[];
}
const g = globalThis as unknown as { __SOVEREIGN_LIMITER__?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = (g.__SOVEREIGN_LIMITER__ ??= new Map());

export interface RateResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateResult {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs);
  if (bucket.hits.length >= limit) {
    const oldest = bucket.hits[0];
    buckets.set(key, bucket);
    return {
      ok: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)),
    };
  }
  bucket.hits.push(now);
  buckets.set(key, bucket);
  // opportunistic cleanup so the map cannot grow unbounded
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.hits.every((t) => now - t > windowMs)) buckets.delete(k);
    }
  }
  return { ok: true, remaining: limit - bucket.hits.length, retryAfterSec: 0 };
}

/* ── CSRF: origin validation for state-changing requests ──── */

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function isMutation(method: string): boolean {
  return MUTATING.has(method.toUpperCase());
}

/**
 * A01 (CSRF) defense: when a browser sends an Origin header on a
 * mutating request, it must match a host this request is actually
 * addressed to (request URL, Host header, or X-Forwarded-Host behind
 * a proxy). Absent Origin (server-to-server / curl) is allowed — CSRF
 * protection only matters for browser-initiated cross-site requests.
 */
export function originAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser client
  if (origin === "null") return false;
  try {
    const originUrl = new URL(origin);
    if (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") return false;
    const originHost = originUrl.host;
    const hosts = new Set<string>();
    try {
      hosts.add(new URL(req.url).host);
    } catch {
      /* ignore malformed */
    }
    const forwarded = req.headers.get("x-forwarded-host");
    if (forwarded) hosts.add(forwarded.split(",")[0].trim());
    const hostHeader = req.headers.get("host");
    if (hostHeader) hosts.add(hostHeader.trim());
    return hosts.has(originHost);
  } catch {
    return false;
  }
}

/* ── WAF-lite: block obvious attack patterns (A03 injection, path traversal) ── */

const ATTACK_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /(\.\.|%2e%2e|%252e%252e)/i, label: "path traversal" },
  { re: /\/\.(env|git|ssh|aws|htaccess|htpasswd|DS_Store|svn|hg)/i, label: "sensitive file" },
  { re: /(wp-admin|wp-login|phpmyadmin|\.php$|\.asp$|\.jsp$|\.cgi$)/i, label: "scanner probe" },
  { re: /(<script|javascript:|onerror=|onload=|eval\()/i, label: "xss payload" },
  { re: /(union\s+select|drop\s+table|insert\s+into|or\s+1=1|;\s*delete\s)/i, label: "sql injection" },
  { re: /(%00|\x00|\\x00)/, label: "null byte" },
  { re: /\/(etc\/passwd|proc\/self|dev\/tcp)/i, label: "lfi" },
  { re: /(constructor\.prototype|__proto__|\.constructor)/, label: "prototype pollution" },
];

export function detectAttack(pathAndQuery: string): string | null {
  let decoded = pathAndQuery;
  try {
    decoded = decodeURIComponent(pathAndQuery);
  } catch {
    /* keep raw */
  }
  for (const p of ATTACK_PATTERNS) {
    if (p.re.test(decoded) || p.re.test(pathAndQuery)) return p.label;
  }
  return null;
}

/* ── input sanitization & validation for API bodies ───────── */

/**
 * Strip control characters and HTML tags, collapse whitespace and hard-cap
 * length. React already escapes output, but stripping tags at the storage
 * boundary means markup can never be persisted or echoed back verbatim.
 */
export function sanitizeText(input: unknown, maxLen = 500): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "")
    .replace(/\s{3,}/g, "  ")
    .trim()
    .slice(0, maxLen);
}

export function isAddress(v: unknown): v is string {
  return typeof v === "string" && /^0x[a-fA-F0-9]{40}$/.test(v);
}

export function sameAddress(a: unknown, b: unknown): boolean {
  return typeof a === "string" && typeof b === "string" && a.toLowerCase() === b.toLowerCase();
}

export function isPositiveNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

export function isId(v: unknown): v is string {
  return typeof v === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(v);
}

export function isRating(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5;
}

export function isEmail(v: unknown): v is string {
  return typeof v === "string" && /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(v);
}

/** Agent-form palette values are strict hex colors. */
export function isHexColor(v: unknown): v is string {
  return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
}

/** Reject dangerous object keys (prototype pollution) at any depth. */
export function hasDangerousKeys(value: unknown, depth = 0): boolean {
  if (depth > 6 || value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((v) => hasDangerousKeys(v, depth + 1));
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") return true;
    if (hasDangerousKeys((value as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

/** Enforce a max JSON body size before parsing. */
export async function readJsonBody(
  req: Request,
  maxBytes = 64 * 1024
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: Response }> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    return {
      ok: false,
      response: jsonProblem(413, "Payload too large", `Body exceeds ${maxBytes} bytes`),
    };
  }
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > maxBytes) {
      return {
        ok: false,
        response: jsonProblem(413, "Payload too large", `Body exceeds ${maxBytes} bytes`),
      };
    }
    body = text ? JSON.parse(text) : {};
  } catch {
    return { ok: false, response: jsonProblem(400, "Invalid JSON", "Request body is not valid JSON") };
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, response: jsonProblem(400, "Invalid body", "Expected a JSON object") };
  }
  if (hasDangerousKeys(body)) {
    return { ok: false, response: jsonProblem(400, "Invalid body", "Object contains forbidden keys") };
  }
  return { ok: true, body: body as Record<string, unknown> };
}

/* ── CORS (same-origin default, explicit allowlist) ───────── */

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin");
  const allowedHosts = [new URL(req.url).host, "localhost:3000", "127.0.0.1:3000"];
  let allowOrigin = "";
  if (origin) {
    try {
      if (allowedHosts.includes(new URL(origin).host)) allowOrigin = origin;
    } catch {
      /* no origin allowed */
    }
  }
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Request-ID",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
  if (allowOrigin) {
    headers["Access-Control-Allow-Origin"] = allowOrigin;
    headers["Access-Control-Allow-Credentials"] = "true";
  }
  return headers;
}
