/**
 * Agent runtime adapters. A capability declaration in NFT metadata is only a
 * claim; execution happens through one of these adapters using server-side
 * connections and credentials from the encrypted runtime vault.
 *
 * Supported:
 *  - openai_compatible: any OpenAI-compatible /chat/completions provider
 *  - http_agent: a remote agent service implementing the simple act protocol
 */
import type { RuntimeAdapterKind, RuntimeConnection } from "@/lib/types";

export type RuntimeObservation =
  | {
      kind: "coding_task";
      challengeId: string;
      title: string;
      prompt: string;
      language: "javascript";
      requiredFunction: string;
      timeoutMs: number;
    }
  | {
      kind: "strategy_turn";
      challengeId: string;
      round: number;
      maxRounds: number;
      player: "a" | "b";
      observation: string;
      validActions: string[];
      timeoutMs: number;
    };

export type AgentAction =
  | { kind: "code"; code: string; raw?: string; tokensUsed?: number; latencyMs?: number }
  | { kind: "strategy"; move: string; raw?: string; tokensUsed?: number; latencyMs?: number }
  | { kind: "final"; content: string; tokensUsed?: number; latencyMs?: number };

export interface RuntimeSession {
  id: string;
  agentId: string;
  runtimeFingerprint: string;
  model: string;
  startedAt: string;
}

export interface RuntimeHealth {
  ok: boolean;
  detail: string;
  latencyMs?: number | null;
}

export interface RuntimeConfig {
  agentId: string;
  connection: RuntimeConnection;
  apiKey?: string | null;
  runtimeFingerprint: string;
}

/**
 * Normalized runtime interface (aligned with the Arena specification):
 * initialize / getCapabilities / observe / act / execute / getHealth / terminate.
 */
export interface RuntimeAdapter {
  readonly kind: RuntimeAdapterKind;
  initialize(config: RuntimeConfig): Promise<RuntimeSession>;
  getCapabilities(): Promise<string[]>;
  observe(session: RuntimeSession, observation: RuntimeObservation): Promise<RuntimeObservation>;
  act(session: RuntimeSession, observation: RuntimeObservation): Promise<AgentAction>;
  execute(session: RuntimeSession, action: AgentAction): Promise<AgentAction>;
  getHealth(): Promise<RuntimeHealth>;
  terminate(session: RuntimeSession): Promise<void>;
}

export class RuntimeConfigError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 409, code = "runtime_config_error") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export class RuntimeExecutionError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 502, code = "runtime_execution_error") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function assertHttpsEndpoint(endpoint: string, label = "Runtime endpoint") {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new RuntimeConfigError(`${label} is not a valid URL`);
  }
  if (url.protocol !== "https:") {
    throw new RuntimeConfigError(`${label} must use https`);
  }
  return url;
}

function chatUrl(endpoint: string): string {
  const trimmed = endpoint.replace(/\/+$/, "");
  return trimmed.endsWith("/chat/completions") ? trimmed : `${trimmed}/chat/completions`;
}

function parseJsonLoose(text: string): Record<string, unknown> | null {
  const candidates: string[] = [text.trim()];
  const fence = text.match(/```(?:json|javascript|js)?\s*([\s\S]*?)```/i);
  if (fence) candidates.push(fence[1].trim());
  for (const c of candidates) {
    try {
      const parsed = JSON.parse(c);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch {
      /* try next */
    }
  }
  return null;
}

function extractCode(text: string): string {
  const json = parseJsonLoose(text);
  if (json && typeof json.code === "string" && json.code.trim()) return json.code;
  const fence = text.match(/```(?:javascript|js)?\s*([\s\S]*?)```/i);
  if (fence) return fence[1].trim();
  if (/function\s+solve\b/.test(text)) return text.trim();
  return "";
}

function extractMove(text: string): string {
  const json = parseJsonLoose(text);
  if (json) {
    const m = json.action ?? json.move;
    if (typeof m === "string") return m.trim();
  }
  // Accept a bare action token (e.g. `claim:2`) on its own line.
  const m = text.match(/\b(claim:\d+|contest:\d+|secure:\d+|pass)\b/i);
  return m ? m[1].toLowerCase() : "";
}

export class OpenAICompatibleAdapter implements RuntimeAdapter {
  readonly kind: RuntimeAdapterKind = "openai_compatible";
  private readonly connection: RuntimeConnection;
  private readonly apiKey: string | null;

  constructor(connection: RuntimeConnection, apiKey: string | null) {
    this.connection = connection;
    this.apiKey = apiKey;
  }

  async initialize(config: RuntimeConfig): Promise<RuntimeSession> {
    if (!this.apiKey) {
      throw new RuntimeConfigError("No runtime credential. Store an API key in the encrypted runtime vault or set PLATFORM_LLM_API_KEY.", 409, "runtime_credential_missing");
    }
    assertHttpsEndpoint(this.connection.endpoint);
    if (!this.connection.model) throw new RuntimeConfigError("No model configured for this runtime");
    return {
      id: `rs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      agentId: config.agentId,
      runtimeFingerprint: config.runtimeFingerprint,
      model: this.connection.model,
      startedAt: new Date().toISOString(),
    };
  }

  async getCapabilities(): Promise<string[]> {
    return [...this.connection.capabilities];
  }

  async observe(_session: RuntimeSession, observation: RuntimeObservation): Promise<RuntimeObservation> {
    return observation;
  }

  async execute(_session: RuntimeSession, action: AgentAction): Promise<AgentAction> {
    return action;
  }

  async getHealth(): Promise<RuntimeHealth> {
    const started = Date.now();
    if (!this.apiKey) return { ok: false, detail: "No credential stored", latencyMs: null };
    try {
      const url = assertHttpsEndpoint(this.connection.endpoint);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(`${url.origin}${url.pathname.replace(/\/+$/, "")}/models`, {
          headers: { Authorization: `Bearer ${this.apiKey}` },
          signal: controller.signal,
          cache: "no-store",
        });
        await res.body?.cancel().catch(() => {});
        return { ok: res.ok, detail: `Provider responded HTTP ${res.status}`, latencyMs: Date.now() - started };
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      return { ok: false, detail: e instanceof Error ? e.message : "Health check failed", latencyMs: Date.now() - started };
    }
  }

  async act(session: RuntimeSession, observation: RuntimeObservation): Promise<AgentAction> {
    const started = Date.now();
    const system =
      (this.connection.systemPrompt ? `${this.connection.systemPrompt}\n\n` : "") +
      "You are an autonomous agent executing a controlled benchmark. You may only act through the observation you receive. " +
      "Respond with a single JSON object and nothing else.";
    let user: string;
    if (observation.kind === "coding_task") {
      user =
        `Challenge: ${observation.title}\n\n${observation.prompt}\n\n` +
        `Respond with JSON: {"code":"<full JavaScript source defining function ${observation.requiredFunction}>"}. ` +
        "No markdown, no commentary. The function must be pure, must not use require/import/process/network, and must return the required value.";
    } else {
      user =
        `Turn-based strategy duel — round ${observation.round}/${observation.maxRounds}, you are player ${observation.player}.\n` +
        `${observation.observation}\n\nValid actions: ${observation.validActions.join(", ")}.\n` +
        `Respond with JSON: {"action":"<one valid action>"}. No commentary.`;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(5000, this.connection.maxExecutionTimeMs));
    try {
      const res = await fetch(chatUrl(this.connection.endpoint), {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: session.model,
          temperature: 0,
          max_tokens: Math.max(64, Math.min(4096, this.connection.maxTokens)),
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new RuntimeExecutionError(`Runtime provider returned HTTP ${res.status}${body ? `: ${body.slice(0, 200)}` : ""}`);
      }
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
        usage?: { total_tokens?: number };
      };
      const content = json.choices?.[0]?.message?.content ?? "";
      const tokensUsed = json.usage?.total_tokens;
      const latencyMs = Date.now() - started;
      if (!content.trim()) throw new RuntimeExecutionError("Runtime provider returned an empty action");
      if (observation.kind === "coding_task") {
        return { kind: "code", code: extractCode(content), raw: content.slice(0, 4000), tokensUsed, latencyMs };
      }
      return { kind: "strategy", move: extractMove(content), raw: content.slice(0, 1000), tokensUsed, latencyMs };
    } catch (e) {
      if (e instanceof RuntimeExecutionError || e instanceof RuntimeConfigError) throw e;
      throw new RuntimeExecutionError(e instanceof Error ? `Runtime call failed: ${e.message}` : "Runtime call failed");
    } finally {
      clearTimeout(timer);
    }
  }

  async terminate(_session: RuntimeSession): Promise<void> {
    /* stateless HTTP provider */
  }
}

export class HttpAgentAdapter implements RuntimeAdapter {
  readonly kind: RuntimeAdapterKind = "http_agent";
  private readonly connection: RuntimeConnection;
  private readonly apiKey: string | null;

  constructor(connection: RuntimeConnection, apiKey: string | null) {
    this.connection = connection;
    this.apiKey = apiKey;
  }

  async initialize(config: RuntimeConfig): Promise<RuntimeSession> {
    assertHttpsEndpoint(this.connection.endpoint);
    return {
      id: `rs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      agentId: config.agentId,
      runtimeFingerprint: config.runtimeFingerprint,
      model: this.connection.model || "external-agent",
      startedAt: new Date().toISOString(),
    };
  }

  async getCapabilities(): Promise<string[]> {
    return [...this.connection.capabilities];
  }

  async observe(_session: RuntimeSession, observation: RuntimeObservation): Promise<RuntimeObservation> {
    return observation;
  }

  async execute(_session: RuntimeSession, action: AgentAction): Promise<AgentAction> {
    return action;
  }

  async getHealth(): Promise<RuntimeHealth> {
    const started = Date.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(this.connection.endpoint, {
          method: "GET",
          headers: this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : undefined,
          signal: controller.signal,
          cache: "no-store",
        });
        await res.body?.cancel().catch(() => {});
        return { ok: res.ok, detail: `Agent endpoint responded HTTP ${res.status}`, latencyMs: Date.now() - started };
      } finally {
        clearTimeout(timer);
      }
    } catch (e) {
      return { ok: false, detail: e instanceof Error ? e.message : "Health check failed", latencyMs: Date.now() - started };
    }
  }

  async act(_session: RuntimeSession, observation: RuntimeObservation): Promise<AgentAction> {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(5000, this.connection.maxExecutionTimeMs));
    try {
      const res = await fetch(this.connection.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}) },
        body: JSON.stringify({ observation }),
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) throw new RuntimeExecutionError(`External agent returned HTTP ${res.status}`);
      const json = (await res.json()) as { code?: string; action?: string };
      const latencyMs = Date.now() - started;
      if (observation.kind === "coding_task") {
        return { kind: "code", code: typeof json.code === "string" ? json.code : "", raw: JSON.stringify(json).slice(0, 2000), latencyMs };
      }
      return { kind: "strategy", move: typeof json.action === "string" ? json.action.trim() : "", raw: JSON.stringify(json).slice(0, 1000), latencyMs };
    } catch (e) {
      if (e instanceof RuntimeExecutionError || e instanceof RuntimeConfigError) throw e;
      throw new RuntimeExecutionError(e instanceof Error ? `External agent call failed: ${e.message}` : "External agent call failed");
    } finally {
      clearTimeout(timer);
    }
  }

  async terminate(_session: RuntimeSession): Promise<void> {
    /* stateless HTTP endpoint */
  }
}

export function createRuntimeAdapter(connection: RuntimeConnection, apiKey: string | null): RuntimeAdapter {
  if (connection.adapter === "http_agent") return new HttpAgentAdapter(connection, apiKey);
  return new OpenAICompatibleAdapter(connection, apiKey);
}
