/**
 * Shared helpers for API route handlers — consistent RFC 7807 errors,
 * validated body parsing and request-level authorization.
 */
import { NextResponse } from "next/server";
import type { Agent, FormType, Rarity, RuntimeStatus } from "@/lib/types";
import {
  isAddress,
  jsonProblem,
  readJsonBody,
  sanitizeText,
} from "@/lib/security";
import { getRequestSession, type SessionPayload } from "@/lib/session";
import { getAdminRole, hasAdminPermission, type AdminRole } from "@/lib/db";
import {
  CATEGORY_IDS,
  CAPABILITY_IDS,
  FORM_TYPE_IDS,
  RUNTIME_PROVIDER_IDS,
  RARITY_IDS,
} from "@/lib/catalog";

export { jsonProblem };
export type { SessionPayload };

export interface ParsedBody {
  ok: true;
  body: Record<string, unknown>;
}
export interface ParseFailure {
  ok: false;
  response: Response;
}

/** JSON body parse with size limit + prototype-pollution key rejection. */
export async function parseBody(req: Request, maxBytes = 64 * 1024): Promise<ParsedBody | ParseFailure> {
  return readJsonBody(req, maxBytes);
}

/**
 * Parse the JSON body and validate it with a Zod schema.
 * Returns 400 problem+json with the first validation issue when invalid.
 */
export async function parseWithSchema<T>(
  req: Request,
  schema: { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: { issues: readonly { path: readonly PropertyKey[]; message: string }[] } } },
  maxBytes = 64 * 1024
): Promise<{ ok: true; body: T } | { ok: false; response: Response }> {
  const parsed = await parseBody(req, maxBytes);
  if (!parsed.ok) return parsed;
  const result = schema.safeParse(parsed.body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path?.length ? issue.path.map(String).join(".") : "body";
    return { ok: false, response: jsonProblem(400, "Validation failed", `${field}: ${issue?.message ?? "invalid input"}`) };
  }
  return { ok: true, body: result.data };
}

/**
 * Resolve the signed-in wallet from the HMAC-signed session cookie. Routes
 * must use this (never a request-supplied address) for actor identity.
 */
export function getSession(req: Request): SessionPayload | null {
  return getRequestSession(req);
}

export function requireWallet(req: Request): { ok: true; address: string; session: SessionPayload } | { ok: false; response: Response } {
  const session = getSession(req);
  if (!session) {
    return { ok: false, response: jsonProblem(401, "Wallet required", "Connect a wallet before performing this action") };
  }
  return { ok: true, address: session.address, session };
}

/**
 * Admin-only gate with role hierarchy (viewer < operator < admin < owner).
 * Requires a signed wallet session whose address holds at least `minRole`
 * in `db.adminRoles` (seeded for SOVEREIGN_ADMIN_ADDRESS / db.adminAddress).
 * Returns 401 without a session, 403 for wallets without a sufficient role.
 */
export function requireAdmin(
  req: Request,
  minRole: AdminRole = "viewer"
): { ok: true; address: string; session: SessionPayload; role: AdminRole } | { ok: false; response: Response } {
  const session = getSession(req);
  if (!session) {
    return { ok: false, response: jsonProblem(401, "Wallet required", "Connect an administrator wallet to perform this action") };
  }
  if (!hasAdminPermission(session.address, minRole)) {
    const role = getAdminRole(session.address);
    return {
      ok: false,
      response: jsonProblem(
        403,
        "Admin role required",
        role
          ? `Your role (${role}) cannot perform this action (requires ${minRole})`
          : "Only administrators may perform this action"
      ),
    };
  }
  return { ok: true, address: session.address, session, role: getAdminRole(session.address)! };
}


export function isAdmin(req: Request): boolean {
  const session = getSession(req);
  return !!session && hasAdminPermission(session.address, "viewer");
}

export function isOwner(agent: Agent, address: string | null): boolean {
  if (!address) return false;
  return agent.owner.toLowerCase() === address.toLowerCase();
}

/* ── field validators ───────────────────────────────────── */

export function cleanString(v: unknown, max: number, fallback = ""): string {
  if (typeof v !== "string") return fallback;
  return sanitizeText(v, max);
}

export function cleanStringArray(v: unknown, allowed: readonly string[], maxItems = 32): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: string[] = [];
  for (const item of v) {
    if (typeof item !== "string") return undefined;
    if (!allowed.includes(item)) return undefined;
    if (!out.includes(item)) out.push(item);
    if (out.length > maxItems) return undefined;
  }
  return out;
}

export function cleanNumber(v: unknown, min: number, max: number): number | undefined {
  if (typeof v !== "number" || !Number.isFinite(v)) return undefined;
  if (v < min || v > max) return undefined;
  return v;
}

export interface SanitizedForm {
  type: FormType;
  primary: string;
  secondary: string;
  glow: number;
  speed: number;
  armor: number;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeForm(v: unknown): SanitizedForm | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const f = v as Record<string, unknown>;
  const type = typeof f.type === "string" && (FORM_TYPE_IDS as string[]).includes(f.type) ? (f.type as FormType) : undefined;
  if (!type) return undefined;
  const primary = typeof f.primary === "string" && HEX_RE.test(f.primary) ? f.primary : undefined;
  const secondary = typeof f.secondary === "string" && HEX_RE.test(f.secondary) ? f.secondary : undefined;
  if (!primary || !secondary) return undefined;
  return {
    type,
    primary,
    secondary,
    glow: clamp01(f.glow, 0.75),
    speed: clamp01(f.speed, 0.5),
    armor: clamp01(f.armor, 0.5),
  };
}

function clamp01(v: unknown, fallback: number): number {
  if (typeof v !== "number" || !Number.isFinite(v)) return fallback;
  return Math.min(1, Math.max(0, Math.round(v * 1000) / 1000));
}

export interface SanitizedRuntime {
  provider: string;
  model: string;
  status: RuntimeStatus;
  endpoint?: string;
}

const RUNTIME_STATUSES: readonly RuntimeStatus[] = ["online", "idle", "offline", "unbound"];

export function sanitizeRuntime(v: unknown): SanitizedRuntime | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const r = v as Record<string, unknown>;
  if (typeof r.provider !== "string" || !RUNTIME_PROVIDER_IDS.includes(r.provider)) return undefined;
  const model = cleanString(r.model, 64, "—") || "—";
  const status: RuntimeStatus =
    typeof r.status === "string" && (RUNTIME_STATUSES as readonly string[]).includes(r.status)
      ? (r.status as RuntimeStatus)
      : r.provider === "unbound"
        ? "unbound"
        : "idle";
  let endpoint: string | undefined;
  if (typeof r.endpoint === "string" && r.endpoint.trim()) {
    const e = sanitizeText(r.endpoint, 200);
    if (!/^https?:\/\/[^\s]+$/i.test(e)) return undefined;
    endpoint = e;
  }
  return { provider: r.provider, model, status, ...(endpoint ? { endpoint } : {}) };
}

export function sanitizeStats(v: unknown): Agent["stats"] | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const s = v as Record<string, unknown>;
  const keys = ["autonomy", "reasoning", "creativity", "interaction", "reliability"] as const;
  const out = {} as Agent["stats"];
  for (const key of keys) {
    const n = s[key];
    if (typeof n !== "number" || !Number.isFinite(n)) return undefined;
    out[key] = Math.min(100, Math.max(0, Math.round(n)));
  }
  return out;
}

export function sanitizeTraits(v: unknown): { label: string; value: number }[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: { label: string; value: number }[] = [];
  for (const item of v.slice(0, 12)) {
    if (!item || typeof item !== "object") return undefined;
    const t = item as Record<string, unknown>;
    const label = cleanString(t.label, 40);
    if (!label) return undefined;
    if (typeof t.value !== "number" || !Number.isFinite(t.value)) return undefined;
    out.push({ label, value: Math.min(100, Math.max(0, Math.round(t.value))) });
  }
  return out;
}

export function sanitizeLicenseTerms(v: unknown): Agent["licenseTerms"] | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const t = v as Record<string, unknown>;
  const keys = ["personal", "commercial", "derivative", "exclusive"] as const;
  const out = { personal: false, commercial: false, derivative: false, exclusive: false };
  for (const key of keys) {
    if (typeof t[key] !== "boolean") return undefined;
    out[key] = t[key] as boolean;
  }
  return out;
}

export function sanitizeProvenance(v: unknown): Agent["provenance"] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: Agent["provenance"] = [];
  for (const item of v.slice(-50)) {
    if (!item || typeof item !== "object") return undefined;
    const p = item as Record<string, unknown>;
    const id = cleanString(p.id, 64);
    const type = cleanString(p.type, 40);
    const title = cleanString(p.title, 140);
    if (!id || !type || !title) return undefined;
    if (typeof p.at !== "string" || Number.isNaN(Date.parse(p.at))) return undefined;
    out.push({
      id,
      type,
      title,
      detail: cleanString(p.detail, 400) || undefined,
      actor: cleanString(p.actor, 64) || undefined,
      txHash: cleanString(p.txHash, 80) || undefined,
      at: p.at,
    });
  }
  return out;
}

export function sanitizeRarity(v: unknown): Rarity | undefined {
  return typeof v === "string" && (RARITY_IDS as readonly string[]).includes(v) ? (v as Rarity) : undefined;
}

export function sanitizeCategory(v: unknown): string | undefined {
  return typeof v === "string" && CATEGORY_IDS.includes(v) ? v : undefined;
}

export function sanitizeCapabilities(v: unknown): string[] | undefined {
  return cleanStringArray(v, CAPABILITY_IDS, 12);
}

/** Validate an Ethereum address or return a 400 response. */
export function requireAddress(v: unknown): { ok: true; address: string } | { ok: false; response: Response } {
  if (!isAddress(v)) return { ok: false, response: jsonProblem(400, "Invalid address", "Expected a 0x-prefixed 40-hex-character address") };
  return { ok: true, address: v };
}

/** Like requireAddress but accepts any non-empty wallet identifier (offers). */
export function requireActor(v: unknown): { ok: true; actor: string } | { ok: false; response: Response } {
  if (typeof v !== "string") return { ok: false, response: jsonProblem(400, "Invalid actor", "Wallet address required") };
  const cleaned = sanitizeText(v, 64);
  if (cleaned.length < 3) return { ok: false, response: jsonProblem(400, "Invalid actor", "Wallet address required") };
  return { ok: true, actor: cleaned };
}

export function ok<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}
