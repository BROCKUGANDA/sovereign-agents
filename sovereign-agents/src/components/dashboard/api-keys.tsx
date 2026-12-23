"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, Loader2, Plus, ShieldAlert } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { EmptyState, Panel } from "@/components/ui/panel";
import { SkeletonRows } from "@/components/ui/skeleton";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { CopyButton } from "@/components/ui/copy-share";
import { useToast } from "@/components/ui/toast";
import { TimeAgo } from "@/components/ui/time";
import { cn } from "@/lib/utils";
import type { ApiKey } from "@/lib/types";

/* ── developer API keys ───────────────────────────────────
   GET /api/apikeys · POST /api/apikeys · DELETE /api/apikeys
   Scoped, revocable keys for the public API. */

const VALID_SCOPES = [
  "agents:read",
  "agents:write",
  "licenses:read",
  "deployments:read",
  "deployments:write",
  "analytics:read",
  "activity:read",
] as const;

export function ApiKeysPanel() {
  const { toast } = useToast();
  const { data, loading, error, refetch } = useApi<{ keys: ApiKey[] }>("/api/apikeys");

  /* create flow */
  const [createOpen, setCreateOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [scopes, setScopes] = useState<string[]>(["agents:read"]);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [created, setCreated] = useState<ApiKey | null>(null);

  /* revoke flow */
  const [revokeTarget, setRevokeTarget] = useState<ApiKey | null>(null);
  const [revoking, setRevoking] = useState(false);

  const keys = data?.keys ?? [];
  const activeCount = keys.filter((k) => !k.revoked).length;

  if (error && !data) {
    return (
      <Panel className="p-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-gold/30 bg-gold/10 text-gold" aria-hidden="true">
            <ShieldAlert className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <MicroLabel bright>Developer keys · restricted</MicroLabel>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              API keys are managed by the platform administrator wallet. Connect the administrator wallet to list, create or revoke keys.
            </p>
          </div>
        </div>
      </Panel>
    );
  }

  const toggleScope = (scope: string, checked: boolean) => {
    setScopes((prev) => (checked ? [...new Set([...prev, scope])] : prev.filter((s) => s !== scope)));
  };

  const openCreate = () => {
    setLabel("");
    setScopes(["agents:read"]);
    setFormError(null);
    setCreated(null);
    setCreateOpen(true);
  };

  const create = async () => {
    const clean = label.trim();
    if (clean.length < 3) {
      setFormError("Give the key a label of at least 3 characters.");
      return;
    }
    if (scopes.length === 0) {
      setFormError("Select at least one scope.");
      return;
    }
    setFormError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/apikeys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: clean, scopes }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(problem.detail ?? problem.title ?? "The key service refused the request.");
      }
      const { key } = (await res.json()) as { key: ApiKey };
      setCreated(key);
      refetch();
      toast({ kind: "success", title: "API key created", body: `“${key.label}” is live — copy the secret now, it is shown only once.` });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not create the key.";
      setFormError(msg);
      toast({ kind: "error", title: "Key creation failed", body: msg });
    } finally {
      setCreating(false);
    }
  };

  const revoke = async () => {
    if (!revokeTarget || revoking) return;
    setRevoking(true);
    try {
      const res = await fetch("/api/apikeys", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: revokeTarget.id }),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(problem.detail ?? problem.title ?? "The key service refused the request.");
      }
      toast({ kind: "success", title: "Key revoked", body: `“${revokeTarget.label}” can no longer authenticate.` });
      setRevokeTarget(null);
      refetch();
    } catch (e) {
      toast({ kind: "error", title: "Revoke failed", body: e instanceof Error ? e.message : "Try again in a moment." });
    } finally {
      setRevoking(false);
    }
  };

  return (
    <Panel className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <MicroLabel bright>Developer keys · {activeCount} active</MicroLabel>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Scoped, revocable credentials for the public API — read-only by default, write scopes only where needed.
          </p>
        </div>
        <Button variant="primary" size="sm" icon={<Plus className="size-3.5" />} onClick={openCreate}>
          Create key
        </Button>
      </div>

      <div className="mt-5">
        {loading && !data ? (
          <SkeletonRows count={Math.min(4, Math.max(2, keys.length))} />
        ) : keys.length === 0 ? (
          <EmptyState
            icon={<KeyRound className="size-7" />}
            title="No API keys yet"
            description="Create a key to query the Sovereign API — agents, licenses, deployments, analytics and activity."
            action={
              <Button variant="outline" size="sm" onClick={openCreate} icon={<Plus className="size-3.5" />}>
                Create your first key
              </Button>
            }
          />
        ) : (
          <ul role="list" aria-label="API keys" className="divide-y divide-line/60">
            {keys.map((key) => (
              <li key={key.id} className={cn("flex flex-wrap items-center gap-x-5 gap-y-3 py-4", key.revoked && "opacity-55")}>
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg border",
                    key.revoked ? "border-danger/30 bg-danger/10 text-danger" : "border-line bg-raised/60 text-accent"
                  )}
                  aria-hidden="true"
                >
                  <KeyRound className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink">{key.label}</span>
                    {key.revoked ? <StatusPill status="revoked" /> : <Badge tone="accent" dot>active</Badge>}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] text-faint">
                    <span>{key.prefix}••••</span>
                    <CopyButton value={key.prefix} label="prefix" compact />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {key.scopes.map((s) => (
                      <Badge key={s} tone="outline">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                  <span className="font-mono text-[10px] text-faint">
                    created <TimeAgo at={key.createdAt} />
                  </span>
                  <span className="font-mono text-[10px] text-faint">
                    {key.lastUsedAt ? (
                      <>
                        last used <TimeAgo at={key.lastUsedAt} />
                      </>
                    ) : (
                      "never used"
                    )}
                  </span>
                  {!key.revoked && (
                    <Button
                      variant="danger"
                      size="sm"
                      className="touch-target mt-1"
                      onClick={() => setRevokeTarget(key)}
                      icon={<ShieldAlert className="size-3.5" />}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* create / created modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        eyebrow="Developer keys"
        title={created ? "Key created" : "Create API key"}
      >
        {created ? (
          <div className="space-y-5">
            <div className="rounded-xl border border-accent/30 bg-accent/[0.06] p-4">
              <MicroLabel bright>{created.label}</MicroLabel>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-line bg-obsidian/70 px-3 py-2.5 font-mono text-sm text-ink">
                  {created.prefix}
                  <span className="text-faint">••••••••</span>
                </code>
                <CopyButton value={created.prefix} label="copy secret" />
              </div>
              <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-gold">
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
                Full secret shown once — copy it now. It will never be displayed again.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {created.scopes.map((s) => (
                <Badge key={s} tone="outline">
                  {s}
                </Badge>
              ))}
            </div>
            <Button variant="primary" full onClick={() => setCreateOpen(false)} icon={<Check className="size-4" />}>
              Done — I stored it safely
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            <Field label="Label" hint="how you will recognize this key" required error={formError ?? undefined}>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. production telemetry"
                maxLength={60}
                aria-label="API key label"
              />
            </Field>
            <fieldset className="space-y-2.5">
              <legend className="micro micro-bright">Scopes</legend>
              <p className="text-[11px] leading-relaxed text-faint">
                Grant the narrowest set that works — scopes can never be widened after creation.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {VALID_SCOPES.map((scope) => {
                  const checked = scopes.includes(scope);
                  return (
                    <label
                      key={scope}
                      className={cn(
                        "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 transition-colors",
                        checked ? "border-accent/50 bg-accent/10" : "border-line bg-raised/40 hover:border-line/80"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => toggleScope(scope, e.target.checked)}
                        className="size-4 accent-[var(--color-accent)]"
                      />
                      <span className={cn("font-mono text-xs", checked ? "text-accent" : "text-muted")}>{scope}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="flex gap-3">
              <Button variant="ghost" full onClick={() => setCreateOpen(false)} disabled={creating}>
                Cancel
              </Button>
              <Button
                variant="primary"
                full
                onClick={() => void create()}
                disabled={creating}
                icon={creating ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              >
                {creating ? "Creating…" : "Create key"}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* revoke confirmation */}
      <Modal
        open={!!revokeTarget}
        onClose={() => setRevokeTarget(null)}
        eyebrow="Developer keys"
        title={revokeTarget ? `Revoke “${revokeTarget.label}”?` : ""}
      >
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-muted">
            Applications using this key will immediately receive <span className="font-mono text-xs text-danger">401</span>{" "}
            responses. The key prefix stays in your history for audit, but the credential is dead — this cannot be undone.
          </p>
          <div className="flex items-center gap-2 rounded-xl border border-line bg-obsidian/50 px-3.5 py-2.5 font-mono text-xs text-faint">
            <Copy className="size-3.5" aria-hidden="true" />
            {revokeTarget?.prefix}•••·
            <span className="ml-auto">{revokeTarget?.scopes.length} scopes</span>
          </div>
          <div className="flex gap-3">
            <Button variant="secondary" full onClick={() => setRevokeTarget(null)} disabled={revoking}>
              Keep key
            </Button>
            <Button
              variant="danger"
              full
              onClick={() => void revoke()}
              disabled={revoking}
              icon={revoking ? <Loader2 className="size-4 animate-spin" /> : <ShieldAlert className="size-4" />}
            >
              {revoking ? "Revoking…" : "Revoke permanently"}
            </Button>
          </div>
        </div>
      </Modal>
    </Panel>
  );
}
