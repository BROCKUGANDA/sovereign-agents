/**
 * Encrypted runtime credential vault.
 *
 * Agent runtime credentials are encrypted with AES-256-GCM and stored
 * server-side in `db.runtimeVault`. The plaintext credential is never
 * returned by any API and never written into NFT metadata or the browser.
 *
 * Key derivation: RUNTIME_VAULT_KEY (32-byte hex or any passphrase) hashed
 * with SHA-256; without the env var a per-process ephemeral key is used
 * (credentials then do not survive a restart and no plaintext is ever
 * persisted).
 */
import crypto from "crypto";
import { db, persist } from "@/lib/db";
import type { RuntimeVaultEntry } from "@/lib/types";

const g = globalThis as unknown as { __SA_VAULT_KEY__?: Buffer };

function vaultKey(): Buffer {
  if (g.__SA_VAULT_KEY__) return g.__SA_VAULT_KEY__;
  const raw = process.env.RUNTIME_VAULT_KEY;
  const key = raw
    ? crypto.createHash("sha256").update(raw).digest()
    : crypto.randomBytes(32);
  g.__SA_VAULT_KEY__ = key;
  return key;
}

export function encryptSecret(plaintext: string): { ciphertext: string; iv: string; tag: string } {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", vaultKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
  };
}

export function decryptSecret(entry: Pick<RuntimeVaultEntry, "ciphertext" | "iv" | "tag">): string | null {
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", vaultKey(), Buffer.from(entry.iv, "base64"));
    decipher.setAuthTag(Buffer.from(entry.tag, "base64"));
    const out = Buffer.concat([decipher.update(Buffer.from(entry.ciphertext, "base64")), decipher.final()]);
    return out.toString("utf8");
  } catch {
    return null;
  }
}

export function setRuntimeCredential(agentId: string, provider: string, secret: string): RuntimeVaultEntry {
  const enc = encryptSecret(secret);
  const entry: RuntimeVaultEntry = {
    agentId,
    provider,
    ...enc,
    updatedAt: new Date().toISOString(),
  };
  db.runtimeVault ??= {};
  db.runtimeVault[agentId] = entry;
  persist();
  return entry;
}

/** Public view of a vault entry: never includes the ciphertext or plaintext. */
export function vaultStatus(agentId: string) {
  const entry = db.runtimeVault?.[agentId];
  if (!entry) return null;
  return {
    agentId: entry.agentId,
    provider: entry.provider,
    stored: true,
    updatedAt: entry.updatedAt,
    lastTest: entry.lastTest ?? null,
  };
}

export function getRuntimeCredential(agentId: string): { provider: string; secret: string } | null {
  const entry = db.runtimeVault?.[agentId];
  if (!entry) return null;
  const secret = decryptSecret(entry);
  if (secret === null) return null;
  return { provider: entry.provider, secret };
}

export function recordVaultTest(agentId: string, result: { ok: boolean; latencyMs: number | null; status: number | null; detail: string }) {
  const entry = db.runtimeVault?.[agentId];
  if (!entry) return null;
  entry.lastTest = { ...result, at: new Date().toISOString() };
  persist();
  return entry.lastTest;
}

export function deleteRuntimeCredential(agentId: string): boolean {
  if (!db.runtimeVault?.[agentId]) return false;
  delete db.runtimeVault[agentId];
  persist();
  return true;
}

/**
 * Perform a real HTTP probe of a runtime endpoint.
 * Sends the decrypted credential as a Bearer token ONLY when one is stored.
 * SSRF-hardened: only http(s), private/loopback/link-local hosts are refused,
 * 5s timeout, no redirects followed.
 */
export async function probeRuntimeEndpoint(endpoint: string, credential?: string): Promise<{ ok: boolean; status: number | null; latencyMs: number | null; detail: string }> {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return { ok: false, status: null, latencyMs: null, detail: "Invalid endpoint URL" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { ok: false, status: null, latencyMs: null, detail: "Endpoint must use http or https" };
  }
  const host = url.hostname.toLowerCase();
  const blocked =
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (blocked) {
    return { ok: false, status: null, latencyMs: null, detail: "Private and loopback endpoints are not allowed for runtime probes" };
  }
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url.toString(), {
      method: "GET",
      headers: credential ? { Authorization: `Bearer ${credential}` } : undefined,
      signal: controller.signal,
      redirect: "manual",
      cache: "no-store",
    });
    const latencyMs = Date.now() - started;
    // Drain the body without reading unbounded data
    try {
      await res.body?.cancel();
    } catch {
      /* ignore */
    }
    return {
      ok: res.status >= 200 && res.status < 400,
      status: res.status,
      latencyMs,
      detail: `Endpoint responded HTTP ${res.status} in ${latencyMs}ms`,
    };
  } catch (e) {
    return {
      ok: false,
      status: null,
      latencyMs: Date.now() - started,
      detail: e instanceof Error && e.name === "AbortError" ? "Endpoint timed out after 5s" : e instanceof Error ? e.message : "Endpoint unreachable",
    };
  } finally {
    clearTimeout(timer);
  }
}
