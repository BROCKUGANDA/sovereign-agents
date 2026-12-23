/**
 * Stateless signed wallet sessions.
 *
 * The session lives in an HttpOnly cookie (`sa_session`) whose payload is
 * HMAC-SHA256 signed. API routes resolve the acting wallet from this cookie
 * only — never from a request-supplied address or a shared global.
 */
import crypto from "crypto";
import { isAddress } from "@/lib/security";
import { redisConsumeNonce, redisIssueNonce } from "@/lib/redis";

export const SESSION_COOKIE = "sa_session";
export const SESSION_TTL_SEC = 12 * 60 * 60; // 12 hours

export interface SessionPayload {
  address: string;
  chainId: number;
  provider: string;
  simulated: boolean;
  issuedAt: number;
  expiresAt: number;
}

const g = globalThis as unknown as { __SA_SESSION_SECRET__?: string };

function secret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) return process.env.SESSION_SECRET;
  g.__SA_SESSION_SECRET__ ??= crypto.randomBytes(32).toString("hex");
  return g.__SA_SESSION_SECRET__;
}

function sign(payload: string): string {
  return crypto.createHmac("sha256", secret()).update(payload).digest("hex");
}

export function createSessionToken(input: {
  address: string;
  chainId: number;
  provider: string;
  simulated: boolean;
}): { token: string; payload: SessionPayload } {
  const now = Date.now();
  const payload: SessionPayload = {
    address: input.address,
    chainId: input.chainId,
    provider: input.provider,
    simulated: input.simulated,
    issuedAt: now,
    expiresAt: now + SESSION_TTL_SEC * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return { token: `${encoded}.${sign(encoded)}`, payload };
}

export function verifySessionToken(token: string | undefined | null): SessionPayload | null {
  if (!token || typeof token !== "string") return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const expected = sign(encoded);
  if (signature.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    if (!isAddress(payload.address)) return null;
    if (typeof payload.expiresAt !== "number" || payload.expiresAt < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(value);
  }
  return out;
}

/** Resolve the signed-in wallet from the request cookies. */
export function getRequestSession(req: Request): SessionPayload | null {
  const token = parseCookies(req.headers.get("cookie"))[SESSION_COOKIE];
  return verifySessionToken(token);
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function sessionCookie(req: Request, token: string, maxAgeSec = SESSION_TTL_SEC): string {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookie(req: Request): string {
  const parts = [`${SESSION_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (isHttpsRequest(req)) parts.push("Secure");
  return parts.join("; ");
}

/* ── one-time sign-in nonces (SIWE-style replay protection) ── */

const nonces: Map<string, number> = ((globalThis as unknown as { __SA_NONCES__?: Map<string, number> }).__SA_NONCES__ ??= new Map());

export const NONCE_TTL_MS = 5 * 60 * 1000;

export function issueNonce(): { nonce: string; expiresAt: number } {
  const now = Date.now();
  for (const [n, exp] of nonces) if (exp < now) nonces.delete(n);
  if (nonces.size > 5000) nonces.clear();
  const nonce = crypto.randomBytes(16).toString("hex");
  const expiresAt = now + NONCE_TTL_MS;
  nonces.set(nonce, expiresAt);
  return { nonce, expiresAt };
}

export function consumeNonce(nonce: unknown): boolean {
  if (typeof nonce !== "string") return false;
  const exp = nonces.get(nonce);
  if (exp === undefined) return false;
  nonces.delete(nonce); // one-time use: replay is impossible
  return exp >= Date.now();
}

/**
 * Async nonce issuing/consuming that prefers Redis (shared across instances
 * on Render) and falls back to the in-process map when REDIS_URL is unset.
 */
export async function issueNonceShared(): Promise<{ nonce: string; expiresAt: number }> {
  const nonce = crypto.randomBytes(16).toString("hex");
  const expiresAt = Date.now() + NONCE_TTL_MS;
  const stored = await redisIssueNonce(nonce, Math.floor(NONCE_TTL_MS / 1000));
  if (!stored) nonces.set(nonce, expiresAt);
  return { nonce, expiresAt };
}

export async function consumeNonceShared(nonce: unknown): Promise<boolean> {
  if (typeof nonce !== "string") return false;
  const fromRedis = await redisConsumeNonce(nonce);
  if (fromRedis !== null) {
    // Redis is authoritative; also drop the local copy if present.
    nonces.delete(nonce);
    return fromRedis;
  }
  return consumeNonce(nonce);
}

export function buildSignInMessage(input: {
  address: string;
  chainId: number;
  nonce: string;
  issuedAt: string;
  expiresAt: string;
  host: string;
}): string {
  return [
    `${input.host} wants you to sign in with your Ethereum account:`,
    input.address,
    "",
    "Sign in to Sovereign Agents. This request does not trigger a transaction or cost gas.",
    "",
    `URI: https://${input.host}`,
    "Version: 1",
    `Chain ID: ${input.chainId}`,
    `Nonce: ${input.nonce}`,
    `Issued At: ${input.issuedAt}`,
    `Expiration Time: ${input.expiresAt}`,
  ].join("\n");
}
