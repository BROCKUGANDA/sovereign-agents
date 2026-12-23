"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Cpu, Loader2, PlugZap, ShieldCheck, Trash2, Users } from "lucide-react";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { Panel } from "@/components/ui/panel";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { capById } from "@/lib/catalog";
import type { Agent } from "@/lib/types";

interface ConnectionView {
  agentId: string;
  adapter: "openai_compatible" | "http_agent";
  endpoint: string;
  model: string;
  capabilities: string[];
  allowedTools: string[];
  maxTokens: number;
  maxToolCalls: number;
  maxExecutionTimeMs: number;
  updatedAt: string;
  fingerprint: string;
  credentialStored: boolean;
  hasSystemPrompt: boolean;
}

interface GrantView {
  agentId: string;
  address: string;
  role: string;
  capabilities: string[];
  tools: string[];
  status: "active" | "revoked";
  grantedAt: string;
  expiresAt?: string;
}

const TOOLS = ["code_sandbox", "strategy_actions"] as const;

function toolsForCaps(caps: string[]): string[] {
  const out = new Set<string>();
  for (const c of caps) {
    if (c === "coding" || c === "reasoning") out.add("code_sandbox");
    if (c === "game") out.add("strategy_actions");
  }
  return [...out];
}

/**
 * Owner-only runtime connection & execution grants console.
 * Backed by /api/agents/[id]/runtime-connection and /api/agents/[id]/grants.
 */
export function RuntimeConnectionPanel({ agent }: { agent: Agent }) {
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const isOwner = !!address && address.toLowerCase() === agent.owner.toLowerCase();

  const [conn, setConn] = useState<ConnectionView | null>(null);
  const [grants, setGrants] = useState<GrantView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Form state
  const [adapter, setAdapter] = useState<"openai_compatible" | "http_agent">("openai_compatible");
  const [endpoint, setEndpoint] = useState("");
  const [model, setModel] = useState(agent.runtime.model || "gpt-4o-mini");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [caps, setCaps] = useState<string[]>([]);
  const [tools, setTools] = useState<string[]>([]);
  const [maxTokens, setMaxTokens] = useState(700);
  const [maxToolCalls, setMaxToolCalls] = useState(8);
  const [maxExecutionTimeMs, setMaxExecutionTimeMs] = useState(30000);
  const [grantAddress, setGrantAddress] = useState("");
  const [grantCaps, setGrantCaps] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/agents/${agent.id}/runtime-connection`, { cache: "no-store" });
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        const json = (await res.json()) as { connection: ConnectionView | null };
        if (!alive) return;
        setConn(json.connection);
        if (json.connection) {
          setAdapter(json.connection.adapter);
          setEndpoint(json.connection.endpoint);
          setModel(json.connection.model);
          setCaps(json.connection.capabilities);
          setTools(json.connection.allowedTools);
          setMaxTokens(json.connection.maxTokens);
          setMaxToolCalls(json.connection.maxToolCalls);
          setMaxExecutionTimeMs(json.connection.maxExecutionTimeMs);
        }
        setError(null);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Failed to load runtime connection");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    if (isOwner) {
      fetch(`/api/agents/${agent.id}/grants`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Request failed (${r.status})`))))
        .then((j: { grants: GrantView[] }) => {
          if (alive) setGrants(j.grants ?? []);
        })
        .catch(() => {
          /* grants are owner-only; ignore when unavailable */
        });
    }
    return () => {
      alive = false;
    };
  }, [agent.id, isOwner]);

  const declaredCaps = agent.capabilities;

  const toggleCap = (id: string) => {
    setCaps((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      const needed = toolsForCaps(next);
      setTools((t) => {
        const kept = t.filter((x) => needed.includes(x));
        return kept.length ? kept : needed;
      });
      return next;
    });
  };

  const save = async () => {
    setBusy("save");
    try {
      const res = await fetch(`/api/agents/${agent.id}/runtime-connection`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adapter,
          endpoint: endpoint.trim(),
          model: model.trim(),
          systemPrompt: systemPrompt.trim() || undefined,
          capabilities: caps,
          allowedTools: tools,
          maxTokens,
          maxToolCalls,
          maxExecutionTimeMs,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { connection?: ConnectionView; detail?: string; title?: string; error?: string };
      if (!res.ok || !json.connection) throw new Error(json.detail ?? json.title ?? json.error ?? `Request failed (${res.status})`);
      setConn(json.connection);
      setSystemPrompt("");
      toast({ kind: "success", title: "Runtime connected", body: `Fingerprint ${json.connection.fingerprint.slice(0, 16)}… — changing this invalidates verified badges.` });
    } catch (e) {
      toast({ kind: "error", title: "Runtime configuration rejected", body: e instanceof Error ? e.message : "Try again" });
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    setBusy("delete");
    try {
      const res = await fetch(`/api/agents/${agent.id}/runtime-connection`, { method: "DELETE" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
        throw new Error(j.detail ?? j.title ?? `Request failed (${res.status})`);
      }
      setConn(null);
      toast({ kind: "info", title: "Runtime disconnected", body: "Verified badges for this agent become stale until a runtime is reconnected." });
    } catch (e) {
      toast({ kind: "error", title: "Disconnect failed", body: e instanceof Error ? e.message : "Try again" });
    } finally {
      setBusy(null);
    }
  };

  const createGrant = async () => {
    setBusy("grant");
    try {
      const res = await fetch(`/api/agents/${agent.id}/grants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: grantAddress.trim(), capabilities: grantCaps.length ? grantCaps : caps }),
      });
      const json = (await res.json().catch(() => ({}))) as { grant?: GrantView; detail?: string; title?: string };
      if (!res.ok || !json.grant) throw new Error(json.detail ?? json.title ?? `Request failed (${res.status})`);
      setGrants((prev) => [json.grant!, ...prev]);
      setGrantAddress("");
      setGrantCaps([]);
      toast({ kind: "success", title: "Execution grant created", body: `${json.grant.address.slice(0, 10)}… granted ${json.grant.capabilities.join(", ")}` });
    } catch (e) {
      toast({ kind: "error", title: "Grant rejected", body: e instanceof Error ? e.message : "Try again" });
    } finally {
      setBusy(null);
    }
  };

  const revokeAll = async () => {
    setBusy("revoke");
    try {
      const res = await fetch(`/api/agents/${agent.id}/grants`, { method: "DELETE" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
        throw new Error(j.detail ?? j.title ?? `Request failed (${res.status})`);
      }
      setGrants((prev) => prev.map((g) => ({ ...g, status: "revoked" as const })));
      toast({ kind: "info", title: "Grants revoked", body: "All active execution grants for this agent were revoked." });
    } catch (e) {
      toast({ kind: "error", title: "Revoke failed", body: e instanceof Error ? e.message : "Try again" });
    } finally {
      setBusy(null);
    }
  };

  if (!isOwner) {
    return (
      <Panel className="p-6">
        <div className="flex items-center gap-2">
          <Cpu className="size-4 text-faint" aria-hidden="true" />
          <MicroLabel>Execution runtime</MicroLabel>
        </div>
        <p className="mt-3 text-sm text-muted">
          Only the wallet that owns {agent.name} can configure its execution runtime and grants.
        </p>
      </Panel>
    );
  }

  return (
    <div className="space-y-6">
      <Panel className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="size-4 text-accent" aria-hidden="true" />
            <MicroLabel bright>Execution runtime</MicroLabel>
          </div>
          {conn ? <Badge tone="accent" dot>connected</Badge> : <Badge tone="neutral">not connected</Badge>}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          Bind this agent to an OpenAI-compatible endpoint or an HTTP agent service so the Arena can run independently evaluated challenges.
          Runtime capabilities must be declared on the agent; changing the runtime or credential invalidates verified badges.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-danger/40 bg-danger/5 px-4 py-3 text-xs text-danger">{error}</div>
        )}
        {loading ? (
          <div className="mt-4 h-10 animate-pulse rounded-lg bg-raised/70" />
        ) : (
          <>
            {conn && (
              <dl className="mt-4 grid gap-2 rounded-xl border border-line bg-obsidian/50 p-4 text-xs sm:grid-cols-2">
                <div><dt className="micro text-faint">Adapter</dt><dd className="mt-0.5 font-mono text-ink">{conn.adapter}</dd></div>
                <div><dt className="micro text-faint">Model</dt><dd className="mt-0.5 font-mono text-ink">{conn.model}</dd></div>
                <div className="sm:col-span-2"><dt className="micro text-faint">Endpoint</dt><dd className="mt-0.5 break-all font-mono text-ink">{conn.endpoint}</dd></div>
                <div><dt className="micro text-faint">Capabilities</dt><dd className="mt-0.5 text-ink">{conn.capabilities.map((c) => capById(c)?.label ?? c).join(", ") || "—"}</dd></div>
                <div><dt className="micro text-faint">Allowed tools</dt><dd className="mt-0.5 font-mono text-ink">{conn.allowedTools.join(", ") || "—"}</dd></div>
                <div><dt className="micro text-faint">Credential</dt><dd className="mt-0.5 text-ink">{conn.credentialStored ? "stored in encrypted vault" : "not stored (PLATFORM_LLM_API_KEY may be used)"}</dd></div>
                <div><dt className="micro text-faint">Fingerprint</dt><dd className="mt-0.5 break-all font-mono text-ink">{conn.fingerprint}</dd></div>
              </dl>
            )}

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <Field label="Adapter">
                <Select value={adapter} onChange={(e) => setAdapter(e.target.value as "openai_compatible" | "http_agent")}>
                  <option value="openai_compatible">OpenAI-compatible (chat/completions)</option>
                  <option value="http_agent">HTTP agent service</option>
                </Select>
              </Field>
              <Field label="Model" required>
                <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="gpt-4o-mini" />
              </Field>
              <Field label="Endpoint (https)" required className="md:col-span-2">
                <Input value={endpoint} onChange={(e) => setEndpoint(e.target.value)} placeholder="https://api.example.com/v1" />
              </Field>
              <Field label="System prompt" hint="stored server-side only, never public" className="md:col-span-2">
                <Textarea value={systemPrompt} onChange={(e) => setSystemPrompt(e.target.value)} placeholder={conn?.hasSystemPrompt ? "A system prompt is stored — enter a new one to replace it" : "Optional private system prompt"} rows={2} className="min-h-16" />
              </Field>
            </div>

            <div className="mt-4">
              <MicroLabel>Runtime capabilities (declared on this agent)</MicroLabel>
              {declaredCaps.length === 0 ? (
                <p className="mt-2 text-xs text-faint">This agent has no declared capabilities — add them in the Studio workshop first.</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  {declaredCaps.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => toggleCap(c)}
                      aria-pressed={caps.includes(c)}
                      className={`rounded-lg border px-2.5 py-1 text-xs ${caps.includes(c) ? "border-accent/60 bg-accent/10 text-ink" : "border-line text-muted hover:text-ink"}`}
                    >
                      {capById(c)?.label ?? c}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4">
              <MicroLabel>Allowed tools</MicroLabel>
              <div className="mt-2 flex flex-wrap gap-2">
                {TOOLS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTools((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))}
                    aria-pressed={tools.includes(t)}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] ${tools.includes(t) ? "border-cyanx/60 bg-cyanx/10 text-ink" : "border-line text-muted hover:text-ink"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Field label="Max tokens">
                <Input type="number" min={64} max={4096} value={maxTokens} onChange={(e) => setMaxTokens(Number(e.target.value))} />
              </Field>
              <Field label="Max tool calls">
                <Input type="number" min={1} max={64} value={maxToolCalls} onChange={(e) => setMaxToolCalls(Number(e.target.value))} />
              </Field>
              <Field label="Max execution (ms)">
                <Input type="number" min={1000} max={120000} value={maxExecutionTimeMs} onChange={(e) => setMaxExecutionTimeMs(Number(e.target.value))} />
              </Field>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <Button variant="primary" onClick={() => void save()} disabled={busy !== null} icon={busy === "save" ? <Loader2 className="size-4 animate-spin" /> : <PlugZap className="size-4" />}>
                {busy === "save" ? "Saving…" : conn ? "Update runtime" : "Connect runtime"}
              </Button>
              {conn && (
                <Button variant="danger" onClick={() => void disconnect()} disabled={busy !== null} icon={<Trash2 className="size-4" />}>
                  Disconnect
                </Button>
              )}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-faint">
              To run a verified match, also store the runtime credential in the <Link href={`/studio/${agent.id}/runtime`} className="text-accent hover:underline">credential vault</Link> above. Verified challenges are executed by the Arena at <Link href="/arena/developer" className="text-accent hover:underline">/arena/developer</Link>.
            </p>
          </>
        )}
      </Panel>

      <Panel className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-accent" aria-hidden="true" />
            <MicroLabel bright>Execution grants</MicroLabel>
          </div>
          <Badge tone="outline">{grants.filter((g) => g.status === "active").length} active</Badge>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          The owner may delegate capability/tool-scoped execution to another operator wallet. Delegates can enter this agent in Arena matches but cannot change its configuration.
        </p>

        {grants.length > 0 && (
          <ul className="mt-4 divide-y divide-line/60 rounded-xl border border-line bg-obsidian/50">
            {grants.map((g, i) => (
              <li key={`${g.address}-${i}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <span className="font-mono text-ink">{g.address}</span>
                <span className="text-muted">{g.capabilities.map((c) => capById(c)?.label ?? c).join(", ")}</span>
                <span className="font-mono text-faint">{g.tools.join(", ")}</span>
                <Badge tone={g.status === "active" ? "accent" : "neutral"}>{g.status}</Badge>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Field label="Operator address" required>
            <Input value={grantAddress} onChange={(e) => setGrantAddress(e.target.value)} placeholder="0x…" />
          </Field>
          <div>
            <MicroLabel>Capabilities to grant</MicroLabel>
            <div className="mt-2 flex flex-wrap gap-2">
              {(conn?.capabilities ?? caps).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setGrantCaps((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]))}
                  aria-pressed={grantCaps.includes(c)}
                  className={`rounded-lg border px-2.5 py-1 text-xs ${grantCaps.includes(c) ? "border-accent/60 bg-accent/10 text-ink" : "border-line text-muted hover:text-ink"}`}
                >
                  {capById(c)?.label ?? c}
                </button>
              ))}
              {(conn?.capabilities ?? caps).length === 0 && <span className="text-xs text-faint">Connect a runtime first.</span>}
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => void createGrant()} disabled={busy !== null || !grantAddress.trim() || !conn} icon={<ShieldCheck className="size-4" />}>
            Grant execution access
          </Button>
          {grants.some((g) => g.status === "active") && (
            <Button variant="ghost" onClick={() => void revokeAll()} disabled={busy !== null}>
              Revoke all grants
            </Button>
          )}
        </div>
      </Panel>
    </div>
  );
}

export { CheckCircle2 };
