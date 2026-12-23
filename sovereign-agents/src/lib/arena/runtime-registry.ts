/**
 * Server-side runtime connection registry and execution authorization.
 *
 * Separation of concerns:
 *  - NFT ownership proves who owns the token.
 *  - A runtime connection binds the agent to an execution endpoint/model.
 *  - Credentials live only in the encrypted runtime vault.
 *  - Execution requires an explicit grant (the owner is implicitly granted the
 *    capabilities configured on their runtime; delegates need an active grant).
 *  - A deterministic fingerprint invalidates verified badges when the runtime
 *    configuration or credential changes.
 */
import crypto from "crypto";
import { db, persist } from "@/lib/db";
import type { Agent, RuntimeAdapterKind, RuntimeConnection, RuntimeGrant } from "@/lib/types";
import { decryptSecret } from "@/lib/runtime-vault";
import { RuntimeConfigError } from "@/lib/arena/runtime";
import { ALLOWED_TOOLS, CAPABILITY_TOOLS } from "@/lib/arena/capability-registry";

export const RUNTIME_ADAPTERS: RuntimeAdapterKind[] = ["openai_compatible", "http_agent"];
export { ALLOWED_TOOLS, CAPABILITY_TOOLS };

export function toolsForCapabilities(capabilities: string[]): string[] {
  const out = new Set<string>();
  for (const c of capabilities) {
    const t = CAPABILITY_TOOLS[c];
    if (t) out.add(t);
  }
  return [...out];
}

/**
 * Platform-level OpenAI-compatible provider defaults. When configured, owners
 * may omit endpoint/model in runtime-connection requests and the platform key
 * (PLATFORM_LLM_API_KEY) is used as the provider credential fallback.
 */
export function platformRuntimeDefaults(): { endpoint: string; model: string; configured: boolean } | null {
  const endpoint = process.env.PLATFORM_LLM_BASE_URL?.trim();
  const model = process.env.PLATFORM_LLM_MODEL?.trim();
  if (!endpoint || !model) return null;
  if (!isHttpsUrl(endpoint)) return null;
  return { endpoint, model, configured: !!process.env.PLATFORM_LLM_API_KEY };
}

function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

/** Live runtime fingerprint including the vault credential's last update time. */
export function runtimeFingerprintFor(conn: RuntimeConnection | undefined | null, agentId: string): string | null {
  if (!conn) return null;
  const vault = db.runtimeVault?.[agentId];
  return sha256(
    JSON.stringify({
      adapter: conn.adapter,
      endpoint: conn.endpoint,
      model: conn.model,
      systemPrompt: conn.systemPrompt ?? "",
      capabilities: [...conn.capabilities].sort(),
      allowedTools: [...conn.allowedTools].sort(),
      maxTokens: conn.maxTokens,
      maxToolCalls: conn.maxToolCalls,
      maxExecutionTimeMs: conn.maxExecutionTimeMs,
      credentialUpdatedAt: vault?.updatedAt ?? null,
      // A rotated credential gets new ciphertext even within the same millisecond.
      credentialFingerprint: vault ? sha256(`${vault.ciphertext}:${vault.iv}:${vault.tag}`) : null,
    })
  );
}

export function getRuntimeConnection(agentId: string): RuntimeConnection | null {
  const conn = db.runtimeConnections?.[agentId];
  if (!conn) return null;
  const fp = runtimeFingerprintFor(conn, agentId);
  if (fp && fp !== conn.fingerprint) {
    conn.fingerprint = fp;
    persist();
  }
  return conn;
}

export function getCurrentRuntimeFingerprint(agentId: string): string | null {
  const conn = db.runtimeConnections?.[agentId];
  return runtimeFingerprintFor(conn, agentId);
}

function clean(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
}

function isHttpsUrl(v: string): boolean {
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

function positiveInt(v: unknown, min: number, max: number): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export interface ConnectRuntimeInput {
  adapter?: unknown;
  endpoint?: unknown;
  model?: unknown;
  systemPrompt?: unknown;
  capabilities?: unknown;
  allowedTools?: unknown;
  maxTokens?: unknown;
  maxToolCalls?: unknown;
  maxExecutionTimeMs?: unknown;
}

/**
 * Owner-only: configure or update the runtime connection for an agent.
 * Capabilities must be declared by the agent; tools must be known and
 * supported by the selected capabilities. A system prompt is stored server-side
 * only and never returned by public agent/metadata APIs.
 */
export function connectRuntime(agentId: string, actor: string, input: ConnectRuntimeInput): RuntimeConnection {
  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) throw new RuntimeConfigError("Agent not found", 404, "agent_not_found");
  if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
    throw new RuntimeConfigError("Only the current owner may configure this agent's runtime", 403, "not_owner");
  }
  if (agent.status === "draft") {
    throw new RuntimeConfigError("Mint the agent before connecting an execution runtime", 409, "agent_not_minted");
  }
  const adapter = String(input.adapter ?? "") as RuntimeAdapterKind;
  if (!RUNTIME_ADAPTERS.includes(adapter)) {
    throw new RuntimeConfigError(`adapter must be one of: ${RUNTIME_ADAPTERS.join(", ")}`, 400);
  }
  const defaults = platformRuntimeDefaults();
  const endpoint = clean(input.endpoint, 500) || defaults?.endpoint || "";
  if (!isHttpsUrl(endpoint)) throw new RuntimeConfigError("Runtime endpoint must be an https URL", 400);
  const model = clean(input.model, 120) || defaults?.model || "";
  if (!model) throw new RuntimeConfigError("model is required", 400);
  const capabilities = Array.isArray(input.capabilities)
    ? [...new Set(input.capabilities.filter((c): c is string => typeof c === "string"))]
    : [];
  if (capabilities.length === 0) throw new RuntimeConfigError("Configure at least one capability on this runtime", 400);
  const undeclared = capabilities.filter((c) => !agent.capabilities.includes(c));
  if (undeclared.length) {
    throw new RuntimeConfigError(`Runtime capabilities must be declared by the agent: ${undeclared.join(", ")}`, 400, "undeclared_capability");
  }
  const toolCandidates = Array.isArray(input.allowedTools)
    ? input.allowedTools.filter((t): t is string => typeof t === "string")
    : toolsForCapabilities(capabilities);
  const allowedTools = [...new Set(toolCandidates)];
  const unknownTools = allowedTools.filter((t) => !(ALLOWED_TOOLS as readonly string[]).includes(t));
  if (unknownTools.length || allowedTools.length === 0) {
    throw new RuntimeConfigError(`allowedTools must be a non-empty subset of: ${ALLOWED_TOOLS.join(", ")}`, 400, "invalid_tools");
  }
  const neededTools = toolsForCapabilities(capabilities);
  const missingTools = neededTools.filter((t) => !allowedTools.includes(t));
  if (missingTools.length) {
    throw new RuntimeConfigError(`The configured capabilities require these tools: ${missingTools.join(", ")}`, 400, "missing_capability_tool");
  }
  const systemPrompt = clean(input.systemPrompt, 4000);
  const maxTokens = positiveInt(input.maxTokens, 64, 4096) ?? 700;
  const maxToolCalls = positiveInt(input.maxToolCalls, 1, 64) ?? 8;
  const maxExecutionTimeMs = positiveInt(input.maxExecutionTimeMs, 1000, 120_000) ?? 30_000;
  const existing = db.runtimeConnections?.[agentId];
  const conn: RuntimeConnection = {
    agentId,
    adapter,
    endpoint,
    model,
    systemPrompt: systemPrompt || undefined,
    capabilities,
    allowedTools,
    maxTokens,
    maxToolCalls,
    maxExecutionTimeMs,
    updatedAt: new Date().toISOString(),
    updatedBy: actor,
    fingerprint: existing?.fingerprint ?? "",
  };
  const fp = runtimeFingerprintFor(conn, agentId);
  conn.fingerprint = fp ?? "";
  db.runtimeConnections ??= {};
  db.runtimeConnections[agentId] = conn;
  agent.runtime = { ...agent.runtime, provider: adapter === "http_agent" ? "custom" : "openai", model, endpoint, status: "online" };
  persist();
  return conn;
}

/** Public (non-secret) runtime connection view. */
export function publicRuntimeConnection(agentId: string) {
  const conn = getRuntimeConnection(agentId);
  if (!conn) return null;
  const vault = db.runtimeVault?.[agentId];
  return {
    agentId: conn.agentId,
    adapter: conn.adapter,
    endpoint: conn.endpoint,
    model: conn.model,
    capabilities: conn.capabilities,
    allowedTools: conn.allowedTools,
    maxTokens: conn.maxTokens,
    maxToolCalls: conn.maxToolCalls,
    maxExecutionTimeMs: conn.maxExecutionTimeMs,
    updatedAt: conn.updatedAt,
    fingerprint: conn.fingerprint,
    credentialStored: !!vault,
    hasSystemPrompt: !!conn.systemPrompt,
  };
}

/** Owner-only: explicit capability/tool grants for delegated operators. */
export function grantRuntimeAccess(input: {
  agentId: string;
  owner: string;
  address?: unknown;
  capabilities?: unknown;
  tools?: unknown;
  expiresAt?: unknown;
}): RuntimeGrant {
  const agent = db.agents.find((a) => a.id === input.agentId);
  if (!agent) throw new RuntimeConfigError("Agent not found", 404);
  if (agent.owner.toLowerCase() !== input.owner.toLowerCase()) throw new RuntimeConfigError("Only the current owner may grant execution access", 403);
  const address = clean(input.address, 42);
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new RuntimeConfigError("address must be a valid 20-byte hex address", 400);
  const conn = getRuntimeConnection(input.agentId);
  if (!conn) throw new RuntimeConfigError("Connect a runtime before granting execution access", 409, "runtime_not_connected");
  const capabilities = Array.isArray(input.capabilities) ? input.capabilities.filter((c): c is string => typeof c === "string") : [];
  if (!capabilities.length || capabilities.some((c) => !conn.capabilities.includes(c))) {
    throw new RuntimeConfigError("Granted capabilities must be a non-empty subset of the configured runtime capabilities", 400);
  }
  const tools = Array.isArray(input.tools) ? input.tools.filter((t): t is string => typeof t === "string") : toolsForCapabilities(capabilities);
  if (!tools.length || tools.some((t) => !conn.allowedTools.includes(t))) {
    throw new RuntimeConfigError("Granted tools must be a non-empty subset of the runtime's allowed tools", 400);
  }
  let expiresAt: string | undefined;
  if (input.expiresAt !== undefined && input.expiresAt !== null && input.expiresAt !== "") {
    const t = new Date(String(input.expiresAt));
    if (Number.isNaN(t.getTime()) || t.getTime() <= Date.now()) throw new RuntimeConfigError("expiresAt must be a future ISO timestamp", 400);
    expiresAt = t.toISOString();
  }
  db.runtimeGrants ??= [];
  // Replace any existing active grant for the same address and agent.
  for (const g of db.runtimeGrants) {
    if (g.agentId === input.agentId && g.address.toLowerCase() === address.toLowerCase() && g.status === "active") {
      g.status = "revoked";
      g.revokedAt = new Date().toISOString();
    }
  }
  const grant: RuntimeGrant = {
    agentId: input.agentId,
    address: address.toLowerCase(),
    role: "operator",
    capabilities,
    tools,
    status: "active",
    grantedBy: input.owner,
    grantedAt: new Date().toISOString(),
    expiresAt,
  };
  db.runtimeGrants.unshift(grant);
  persist();
  return grant;
}

export function revokeRuntimeGrants(agentId: string, owner: string, address?: string): number {
  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) throw new RuntimeConfigError("Agent not found", 404);
  if (agent.owner.toLowerCase() !== owner.toLowerCase()) throw new RuntimeConfigError("Only the current owner may revoke execution access", 403);
  let n = 0;
  for (const g of db.runtimeGrants ?? []) {
    if (g.agentId !== agentId || g.status !== "active") continue;
    if (address && g.address !== address.toLowerCase()) continue;
    g.status = "revoked";
    g.revokedAt = new Date().toISOString();
    n++;
  }
  if (n) persist();
  return n;
}

export function listRuntimeGrants(agentId: string): RuntimeGrant[] {
  return (db.runtimeGrants ?? []).filter((g) => g.agentId === agentId);
}

/* ─────────────────────────── policy engine ─────────────────────────── */

export interface ExecutionAuthorization {
  ok: true;
  agent: Agent;
  connection: RuntimeConnection;
  via: "owner" | "grant";
  capabilities: string[];
  tools: string[];
  fingerprint: string;
  runtimeCredentialUpdatedAt: string | null;
}

function grantIsActive(g: RuntimeGrant): boolean {
  if (g.status !== "active") return false;
  if (g.expiresAt && new Date(g.expiresAt).getTime() <= Date.now()) return false;
  return true;
}

/**
 * Validate whether `actor` may execute `capabilityId` (with `tool`) for an
 * agent. Ownership of the NFT alone is not enough: a configured runtime and
 * an active grant for explicit capabilities/tools are required.
 */
export function authorizeExecution(input: { agentId: string; actor: string; capabilityId: string; tool: string; requireAgentCapability?: boolean }): ExecutionAuthorization {
  const agent = db.agents.find((a) => a.id === input.agentId);
  if (!agent) throw new RuntimeConfigError("Agent not found", 404, "agent_not_found");
  if (agent.status === "draft") throw new RuntimeConfigError("Mint the agent before executing it", 409, "agent_not_minted");
  const connection = getRuntimeConnection(input.agentId);
  if (!connection) throw new RuntimeConfigError("No execution runtime is connected for this agent", 409, "runtime_not_connected");
  if (input.requireAgentCapability !== false && !agent.capabilities.includes(input.capabilityId)) {
    throw new RuntimeConfigError(`The agent does not declare capability ${input.capabilityId}`, 409, "capability_not_declared");
  }
  if (!connection.capabilities.includes(input.capabilityId)) {
    throw new RuntimeConfigError(`Capability ${input.capabilityId} is not configured on the runtime`, 409, "capability_not_configured");
  }
  const toolSupported = CAPABILITY_TOOLS[input.capabilityId];
  if (input.tool !== toolSupported || !connection.allowedTools.includes(input.tool)) {
    throw new RuntimeConfigError(`Tool ${input.tool} is not authorized for capability ${input.capabilityId}`, 403, "tool_not_allowed");
  }
  const fp = runtimeFingerprintFor(connection, input.agentId);
  if (!fp) throw new RuntimeConfigError("Runtime fingerprint unavailable", 500);
  const isOwner = agent.owner.toLowerCase() === input.actor.toLowerCase();
  if (isOwner) {
    return { ok: true, agent, connection, via: "owner", capabilities: [input.capabilityId], tools: [input.tool], fingerprint: fp, runtimeCredentialUpdatedAt: db.runtimeVault?.[input.agentId]?.updatedAt ?? null };
  }
  const grant = (db.runtimeGrants ?? []).find(
    (g) => g.agentId === input.agentId && g.address.toLowerCase() === input.actor.toLowerCase() && grantIsActive(g) && g.capabilities.includes(input.capabilityId) && g.tools.includes(input.tool)
  );
  if (!grant) {
    throw new RuntimeConfigError("No active execution grant covers this capability and tool for your wallet", 403, "execution_not_authorized");
  }
  return { ok: true, agent, connection, via: "grant", capabilities: [input.capabilityId], tools: [input.tool], fingerprint: fp, runtimeCredentialUpdatedAt: db.runtimeVault?.[input.agentId]?.updatedAt ?? null };
}

/* ─────────────────────────── short-lived execution tokens ─────────────────────────── */

function tokenKey(): Buffer {
  const raw = process.env.EXECUTION_TOKEN_SECRET || process.env.SESSION_SECRET || process.env.RUNTIME_VAULT_KEY || "sovereign-execution-ephemeral";
  return crypto.createHash("sha256").update(raw).digest();
}

export interface ExecutionTokenPayload {
  agentId: string;
  actor: string;
  capabilityId: string;
  tool: string;
  runtimeFingerprint: string;
  exp: number;
}

export function issueExecutionToken(input: Omit<ExecutionTokenPayload, "exp">, ttlSeconds = 60): string {
  const payload: ExecutionTokenPayload = { ...input, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", tokenKey()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyExecutionToken(token: string): ExecutionTokenPayload | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", tokenKey()).update(body).digest("base64url");
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as ExecutionTokenPayload;
    if (!payload.exp || payload.exp <= Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Resolve the API key for a runtime: encrypted vault first, then platform key. */
export function runtimeApiKey(agentId: string): string | null {
  const entry = db.runtimeVault?.[agentId];
  if (entry) {
    const secret = decryptSecret(entry);
    if (secret) return secret;
  }
  return process.env.PLATFORM_LLM_API_KEY || null;
}
