"use client";

import { useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, Loader2, PlugZap, Plus, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, SectionHeading, Skeleton } from "@/components/ui/panel";
import { DataTable } from "@/components/ui/table";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { TimeAgo } from "@/components/ui/time";
import { formatNumber } from "@/lib/format";
import type { ApiKey, Platform } from "@/lib/types";

const API_SCOPES = [
  "agents:read",
  "agents:write",
  "licenses:read",
  "licenses:write",
  "deployments:read",
  "deployments:write",
  "analytics:read",
  "activity:read",
] as const;

export function AdminIntegrations() {
  const { toast } = useToast();
  const platforms = useApi<{ platforms: Platform[] }>("/api/platforms");
  const keysApi = useApi<{ keys: ApiKey[] }>("/api/apikeys");

  const [connected, setConnected] = useState<Record<string, boolean>>({});
  const [testing, setTesting] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newScopes, setNewScopes] = useState<string[]>(["agents:read"]);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKey | null>(null);
  const [revoking, setRevoking] = useState(false);

  const isConnected = (p: Platform) => connected[p.id] ?? p.status === "connected";
  const connectedCount = (platforms.data?.platforms ?? []).filter((p) => isConnected(p)).length;
  const keys = keysApi.data?.keys ?? [];
  const activeKeys = keys.filter((k) => !k.revoked);

  const [adapterChecks, setAdapterChecks] = useState<Record<string, { authenticated: boolean; detail: string | null; latencyMs: number; checkedAt: string }>>({});

  const testWebhook = async (p: Platform) => {
    setTesting(p.id);
    try {
      const res = await fetch(`/api/metaverse/adapters?platformId=${encodeURIComponent(p.id)}`, { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as { authenticated?: boolean; detail?: string | null; latencyMs?: number; checkedAt?: string; error?: string };
      if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
      const check = {
        authenticated: !!json.authenticated,
        detail: json.detail ?? null,
        latencyMs: json.latencyMs ?? 0,
        checkedAt: json.checkedAt ?? new Date().toISOString(),
      };
      setAdapterChecks((prev) => ({ ...prev, [p.id]: check }));
      toast({
        kind: check.authenticated ? "success" : "error",
        title: `${p.name} adapter — ${check.authenticated ? "reachable" : "not reachable"}`,
        body: check.detail ?? (check.authenticated ? `Responded in ${check.latencyMs}ms` : "No detail returned"),
      });
    } catch (e) {
      toast({ kind: "error", title: `${p.name} check failed`, body: e instanceof Error ? e.message : "Could not reach the adapter check" });
    } finally {
      setTesting(null);
    }
  };

  const toggleConnection = (p: Platform) => {
    const next = !isConnected(p);
    setConnected((c) => ({ ...c, [p.id]: next }));
    toast({
      kind: next ? "info" : "info",
      title: next ? `${p.name} re-enabled locally` : `${p.name} hidden from deployment picker`,
      body: next
        ? `Formats ${p.formats.join(", ")} shown in the deployment flow. Platform connection state is managed by the adapter configuration.`
        : "Existing deployments are unaffected.",
    });
  };

  const copyKey = (k: ApiKey) => {
    navigator.clipboard?.writeText(`${k.prefix}_…`).catch(() => {});
    setCopiedKey(k.id);
    setTimeout(() => setCopiedKey(null), 1400);
  };

  const createKey = async () => {
    const label = newLabel.trim();
    if (label.length < 3) {
      setFormError("Label must be at least 3 characters.");
      return;
    }
    if (newScopes.length === 0) {
      setFormError("Select at least one scope.");
      return;
    }
    setFormError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/apikeys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label, scopes: newScopes }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(p.detail ?? p.title ?? "Key creation failed");
      }
      toast({ kind: "success", title: "API key created", body: `“${label}” is now active.` });
      setNewLabel("");
      setNewScopes(["agents:read"]);
      setCreateOpen(false);
      keysApi.refetch();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not create the key.");
    } finally {
      setCreating(false);
    }
  };

  const revokeKey = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      const res = await fetch("/api/apikeys", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: revokeTarget.id }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(p.detail ?? p.title ?? "Revoke failed");
      }
      toast({ kind: "success", title: "Key revoked", body: `“${revokeTarget.label}” can no longer authenticate.` });
      setRevokeTarget(null);
      keysApi.refetch();
    } catch (e) {
      toast({ kind: "error", title: "Revoke failed", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Metaverse adapters"
        title="Integrations"
        description="Platform adapters, webhook health and API credentials for the deployment network."
        actions={
          <div className="flex items-center gap-2">
            <StatusPill status="active" />
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
              {connectedCount} connected
            </span>
          </div>
        }
      />

      <section className="space-y-4">
        <SectionHeading eyebrow="Adapters" title="Platforms" className="max-w-lg" />
        {platforms.loading && !platforms.data ? (
          <Skeleton className="h-72" />
        ) : (
          <DataTable
            empty="No platforms registered"
            rows={platforms.data?.platforms ?? []}
            columns={[
              {
                key: "platform",
                label: "Platform",
                render: (p: Platform) => (
                  <div className="flex items-center gap-3">
                    <span
                      className="flex size-8 items-center justify-center rounded-lg border border-line"
                      style={{ background: `hsl(${p.hue} 70% 60% / 0.12)`, color: `hsl(${p.hue} 80% 70%)` }}
                    >
                      <PlugZap className="size-4" />
                    </span>
                    <div>
                      <div className="text-sm font-medium text-ink">{p.name}</div>
                      <div className="font-mono text-[10px] text-faint">{formatNumber(p.deployments)} deployments</div>
                    </div>
                  </div>
                ),
              },
              {
                key: "status",
                label: "Adapter",
                render: (p: Platform) => <StatusPill status={isConnected(p) ? "connected" : p.status} />,
              },
              {
                key: "formats",
                label: "Formats",
                render: (p: Platform) => (
                  <div className="flex gap-1.5">
                    {p.formats.map((f) => (
                      <Badge key={f} tone="outline">{f}</Badge>
                    ))}
                  </div>
                ),
              },
              {
                key: "latency",
                label: "Latency",
                render: (p: Platform) => (
                  <span className="font-mono text-xs text-muted">{p.latencyMs ? `${p.latencyMs}ms` : "—"}</span>
                ),
              },
              {
                key: "sync",
                label: "Adapter check",
                render: (p: Platform) => {
                  const chk = adapterChecks[p.id];
                  if (!chk) return <span className="font-mono text-xs text-muted">not checked</span>;
                  return (
                    <span className="flex flex-col gap-0.5 font-mono text-[10px]">
                      <span className={chk.authenticated ? "text-accent" : "text-danger"}>
                        {chk.authenticated ? "reachable" : "unreachable"} · {chk.latencyMs}ms
                      </span>
                      <span className="max-w-[220px] truncate text-faint" title={chk.detail ?? ""}>{chk.detail ?? "—"}</span>
                    </span>
                  );
                },
              },
              {
                key: "actions",
                label: "Actions",
                className: "text-right",
                render: (p: Platform) => (
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={testing === p.id || !isConnected(p)}
                      onClick={() => testWebhook(p)}
                    >
                      {testing === p.id ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" />
                          Testing
                        </>
                      ) : (
                        "Test adapter"
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant={isConnected(p) ? "danger" : "outline"}
                      disabled={p.status === "coming"}
                      onClick={() => toggleConnection(p)}
                    >
                      {isConnected(p) ? "Disconnect" : "Connect"}
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <SectionHeading
            eyebrow="Credentials"
            title="API keys"
            description="Server-to-server access to the Sovereign API. Keys are scoped and revocable."
            className="max-w-lg"
          />
          <Button variant="primary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => setCreateOpen(true)}>
            Create key
          </Button>
        </div>
        <Panel className="divide-y divide-line/60">
          {keysApi.loading && !keysApi.data ? (
            <div className="p-5">
              <Skeleton className="h-20" />
            </div>
          ) : keys.length === 0 ? (
            <div className="p-5">
              <EmptyState
                icon={<KeyRound className="size-6" />}
                title="No API keys yet"
                body="Create a scoped key to access the Sovereign API from your own services."
                action={<Button variant="outline" size="sm" onClick={() => setCreateOpen(true)}>Create the first key</Button>}
              />
            </div>
          ) : (
            keys.map((k) => {
              const shown = revealed[k.id];
              return (
                <div key={k.id} className="flex flex-wrap items-center gap-4 p-5">
                  <KeyRound className={k.revoked ? "size-5 shrink-0 text-faint" : "size-5 shrink-0 text-gold"} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-ink">{k.label}</span>
                      {k.revoked ? <Badge tone="neutral">revoked</Badge> : <Badge tone="accent">active</Badge>}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <code className="rounded-md border border-line bg-void/60 px-2.5 py-1 font-mono text-[11px] text-cyanx">
                        {shown ? `${k.prefix}_${"•".repeat(24)}` : `${k.prefix}_••••••••••••`}
                      </code>
                      <button
                        type="button"
                        onClick={() => setRevealed((r) => ({ ...r, [k.id]: !r[k.id] }))}
                        className="rounded-lg border border-line bg-raised/40 p-1.5 text-faint transition-colors hover:border-accent/40 hover:text-ink"
                        aria-label={shown ? "Hide key" : "Show key"}
                      >
                        {shown ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyKey(k)}
                        className="rounded-lg border border-line bg-raised/40 p-1.5 text-faint transition-colors hover:border-accent/40 hover:text-ink"
                        aria-label="Copy key"
                      >
                        {copiedKey === k.id ? <Check className="size-3.5 text-accent" /> : <Copy className="size-3.5" />}
                      </button>
                    </div>
                    <p className="mt-1.5 font-mono text-[10px] text-faint">
                      created <TimeAgo at={k.createdAt} /> · scopes: {k.scopes.join(", ") || "none"}
                    </p>
                  </div>
                  {!k.revoked && (
                    <Button
                      size="sm"
                      variant="danger"
                      icon={<Trash2 className="size-3.5" />}
                      onClick={() => setRevokeTarget(k)}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </Panel>
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
          {activeKeys.length} active key{activeKeys.length === 1 ? "" : "s"} · full secret values are never stored
        </p>
      </section>

      {/* create key modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} eyebrow="Developer API" title="Create an API key">
        <div className="space-y-5">
          <Field label="Label" required hint="what is this key for?">
            <Input value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Production deploy bot" maxLength={60} />
          </Field>
          <Field label="Scopes" required>
            <div className="flex flex-wrap gap-2 pt-1">
              {API_SCOPES.map((s) => {
                const active = newScopes.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setNewScopes((prev) => (active ? prev.filter((x) => x !== s) : [...prev, s]))}
                    className={
                      active
                        ? "rounded-full border border-accent/60 bg-accent/15 px-3 py-1.5 font-mono text-[11px] text-accent"
                        : "rounded-full border border-line bg-raised/50 px-3 py-1.5 font-mono text-[11px] text-muted hover:text-ink"
                    }
                  >
                    {s}
                  </button>
                );
              })}
            </div>
          </Field>
          {formError && (
            <p role="alert" className="text-xs text-danger">
              {formError}
            </p>
          )}
          <div className="flex gap-3">
            <Button variant="secondary" full onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" full onClick={() => void createKey()} disabled={creating}>
              {creating ? "Creating…" : "Create key"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* revoke confirm */}
      <Modal open={!!revokeTarget} onClose={() => setRevokeTarget(null)} eyebrow="Revoke API key" title="Revoke this key?">
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-muted">
            “{revokeTarget?.label}” will stop authenticating immediately. This cannot be undone.
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" full onClick={() => setRevokeTarget(null)}>
              Keep key
            </Button>
            <Button variant="danger" full onClick={() => void revokeKey()} disabled={revoking}>
              {revoking ? "Revoking…" : "Revoke key"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
