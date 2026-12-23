"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, Loader2, Plus, ShieldCheck, UserCog, Wallet as WalletIcon } from "lucide-react";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip, Field, Input, Select, Slider, Toggle } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { Modal } from "@/components/ui/modal";
import { DataTable } from "@/components/ui/table";
import { Timeline } from "@/components/ui/agent-card";
import { AddressChip, Identicon } from "@/components/ui/address";
import { StudioNav } from "@/components/studio/studio-nav";
import { useToast } from "@/components/ui/toast";
import { useWallet } from "@/stores/wallet";
import type { Agent, ProvenanceEvent } from "@/lib/types";
import { cn } from "@/lib/utils";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { delegateOnChain, revokeDelegationOnChain } from "@/lib/chain/client-tx";

/* ── operator delegation + execution policy, persisted via
      /api/agents/[id]/permissions (owner-only writes) ─────── */

const SCOPES = ["Run", "Speak", "Transact", "Deploy"] as const;
type Scope = (typeof SCOPES)[number];

interface Operator {
  address: string;
  role: string;
  scopes: Scope[];
  budgetCallsPerDay: number;
  status: "active" | "paused";
  grantedAt: string;
}

interface Policy {
  confirmTransfers: boolean;
  allowExternalApis: boolean;
  rateLimit: number;
  sessionTtl: string;
}

const DEFAULT_POLICY: Policy = {
  confirmTransfers: true,
  allowExternalApis: false,
  rateLimit: 60,
  sessionTtl: "24h",
};

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

export function PermissionsConsole({ agent }: { agent: Agent }) {
  const { toast } = useToast();
  const address = useWallet((s) => s.address);
  const isOwner = !!address && address.toLowerCase() === agent.owner.toLowerCase();

  const [operators, setOperators] = useState<Operator[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<Operator | null>(null);

  const [policyApplied, setPolicyApplied] = useState<Policy>(DEFAULT_POLICY);
  const [policyDraft, setPolicyDraft] = useState<Policy>(DEFAULT_POLICY);
  const policyDirty =
    policyDraft.confirmTransfers !== policyApplied.confirmTransfers ||
    policyDraft.allowExternalApis !== policyApplied.allowExternalApis ||
    policyDraft.rateLimit !== policyApplied.rateLimit ||
    policyDraft.sessionTtl !== policyApplied.sessionTtl;

  const [log, setLog] = useState<ProvenanceEvent[]>([]);

  const appendLog = useCallback(
    (title: string, detail: string, actor: string) => {
      setLog((l) => [
        { id: `pl-${Date.now().toString(36)}`, type: "updated", title, detail, at: new Date().toISOString(), actor },
        ...l,
      ]);
    },
    []
  );

  const applyServerPermissions = useCallback(
    (data: { operators: Operator[]; policy: Policy }) => {
      setOperators(data.operators ?? []);
      setPolicyApplied({ ...DEFAULT_POLICY, ...(data.policy ?? {}) });
      setPolicyDraft({ ...DEFAULT_POLICY, ...(data.policy ?? {}) });
    },
    []
  );

  /* load persisted permissions on mount */
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/agents/${encodeURIComponent(agent.id)}/permissions`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        return (await res.json()) as { permissions: { operators: Operator[]; policy: Policy } };
      })
      .then((data) => {
        if (!cancelled) applyServerPermissions(data.permissions);
      })
      .catch(() => {
        /* fall back to defaults */
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [agent.id, applyServerPermissions]);

  /* add operator form */
  const [newAddress, setNewAddress] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newScopes, setNewScopes] = useState<Scope[]>([]);
  const [newBudget, setNewBudget] = useState("1000");
  const [formTouched, setFormTouched] = useState(false);

  const addressOk = ADDRESS_RE.test(newAddress);
  const scopesOk = newScopes.length >= 1;
  const budgetOk = /^\d+$/.test(newBudget.trim()) && Number(newBudget) > 0;

  const saveOperator = async () => {
    setFormTouched(true);
    if (!addressOk || !scopesOk || !budgetOk || busy) return;
    setBusy(true);
    try {
      let txHash: string | undefined;
      if (agent.tokenId) {
        const config = getWagmiConfig();
        txHash = await delegateOnChain(
          config,
          BigInt(agent.tokenId),
          newAddress as `0x${string}`,
          newScopes,
          Number(newBudget),
          Math.floor(Date.now() / 1000) + 24 * 3600
        );
      }
      const res = await fetch(`/api/agents/${encodeURIComponent(agent.id)}/permissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          address: newAddress,
          role: newRole.trim(),
          scopes: newScopes,
          budgetCallsPerDay: Number(newBudget),
          txHash,
        }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(p.detail ?? p.title ?? "Grant failed");
      }
      const { permissions } = (await res.json()) as { permissions: { operators: Operator[]; policy: Policy } };
      applyServerPermissions(permissions);
      appendLog(
        "Operator granted",
        `Scopes ${newScopes.join(", ")} · ${Number(newBudget).toLocaleString()} calls/day`,
        address ?? agent.owner
      );
      toast({
        kind: "chain",
        title: "Operator granted",
        body: `${newAddress.slice(0, 10)}… can now ${newScopes.join(", ").toLowerCase()} on behalf of ${agent.name}.`,
      });
      setNewAddress("");
      setNewRole("");
      setNewScopes([]);
      setNewBudget("1000");
      setFormTouched(false);
      setAddOpen(false);
    } catch (e) {
      toast({ kind: "error", title: "Could not grant operator", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (op: Operator) => {
    if (busy) return;
    setBusy(true);
    try {
      let txHash: string | undefined;
      if (agent.tokenId) {
        const config = getWagmiConfig();
        txHash = await revokeDelegationOnChain(config, BigInt(agent.tokenId), op.address as `0x${string}`);
      }
      const res = await fetch(`/api/agents/${encodeURIComponent(agent.id)}/permissions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke", address: op.address, txHash }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(p.detail ?? p.title ?? "Revoke failed");
      }
      const { permissions } = (await res.json()) as { permissions: { operators: Operator[]; policy: Policy } };
      applyServerPermissions(permissions);
      appendLog("Operator revoked", `${op.address.slice(0, 10)}… — all scopes withdrawn immediately`, address ?? agent.owner);
      toast({ kind: "success", title: "Operator revoked", body: `${op.address.slice(0, 10)}… lost all execution authority.` });
      setRevokeTarget(null);
    } catch (e) {
      toast({ kind: "error", title: "Could not revoke operator", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setBusy(false);
    }
  };

  const applyPolicy = async () => {
    if (busy || !policyDirty) return;
    setBusy(true);
    const changes: string[] = [];
    if (policyDraft.confirmTransfers !== policyApplied.confirmTransfers)
      changes.push(`transfer confirmation ${policyDraft.confirmTransfers ? "required" : "off"}`);
    if (policyDraft.allowExternalApis !== policyApplied.allowExternalApis)
      changes.push(`external APIs ${policyDraft.allowExternalApis ? "allowed" : "blocked"}`);
    if (policyDraft.rateLimit !== policyApplied.rateLimit) changes.push(`rate limit ${policyDraft.rateLimit}/min`);
    if (policyDraft.sessionTtl !== policyApplied.sessionTtl) changes.push(`session TTL ${policyDraft.sessionTtl}`);
    try {
      const res = await fetch(`/api/agents/${encodeURIComponent(agent.id)}/permissions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ policy: policyDraft }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(p.detail ?? p.title ?? "Policy update failed");
      }
      const { permissions } = (await res.json()) as { permissions: { operators: Operator[]; policy: Policy } };
      applyServerPermissions(permissions);
      appendLog("Execution policy updated", changes.join(" · ") || "no material change", address ?? agent.owner);
      toast({
        kind: "success",
        title: "Policy applied",
        body: `${changes.length} change${changes.length === 1 ? "" : "s"} saved to the delegation registry.`,
      });
    } catch (e) {
      toast({ kind: "error", title: "Could not apply policy", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <StudioNav agent={agent} />
      <div className="mx-auto max-w-7xl px-6 py-10 pb-24">
        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          <div className="space-y-8">
            {/* ── (a) owner card ── */}
            <Panel glow className="flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center">
              <div className="relative">
                <Identicon seed={agent.owner} size={52} />
                <span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full border border-accent/50 bg-void text-accent">
                  <KeyRound className="size-3" />
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-sm font-semibold text-ink">Token authority</span>
                  <Badge tone="gold">owner</Badge>
                  {isOwner && <Badge tone="accent" dot>you</Badge>}
                </div>
                <div className="mt-2">
                  <AddressChip address={agent.owner} size={18} />
                </div>
                <p className="mt-2 text-xs leading-relaxed text-faint">
                  The NFT owner holds identity authority — transfers, licensing and vessel provenance all
                  resolve to this address.
                </p>
              </div>
              <div className="shrink-0 rounded-xl border border-line bg-obsidian/50 px-4 py-3 text-center">
                <div className="font-display text-xl font-semibold text-ink">{operators.length}</div>
                <div className="micro !text-[8px] mt-1">operators</div>
              </div>
            </Panel>

            {!isOwner && (
              <div className="rounded-xl border border-gold/30 bg-gold/5 px-4 py-3 text-xs text-gold" role="note">
                Connect the owner wallet ({agent.owner.slice(0, 10)}…) to add or revoke operators and change the execution policy.
              </div>
            )}

            {/* ── (b) operators ── */}
            <section>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <MicroLabel className="text-accent">operator delegation</MicroLabel>
                  <h2 className="mt-2 font-display text-xl font-semibold tracking-tight text-ink">
                    Who can act as this agent?
                  </h2>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="size-3.5" />}
                  onClick={() => setAddOpen(true)}
                  disabled={!isOwner}
                >
                  Add operator
                </Button>
              </div>
              <div className="mt-6">
                {loading ? (
                  <p className="py-10 text-center text-xs text-faint">Loading operators…</p>
                ) : (
                  <DataTable
                    empty="No operators — this agent cannot execute anything on its own."
                    columns={[
                      {
                        key: "address",
                        label: "Address",
                        render: (op: Operator) => (
                          <div className="min-w-0">
                            <AddressChip address={op.address} size={18} />
                            <div className="mt-1.5 max-w-56 truncate text-[11px] text-faint">{op.role}</div>
                          </div>
                        ),
                      },
                      {
                        key: "scopes",
                        label: "Scopes",
                        render: (op: Operator) => (
                          <div className="flex flex-wrap gap-1.5">
                            {SCOPES.map((s) => (
                              <Badge key={s} tone={op.scopes.includes(s) ? "cyan" : "outline"} className={cn(!op.scopes.includes(s) && "opacity-40")}>
                                {s}
                              </Badge>
                            ))}
                          </div>
                        ),
                      },
                      { key: "budget", label: "Budget", render: (op: Operator) => <span className="font-mono text-xs text-muted">{op.budgetCallsPerDay.toLocaleString()} calls/day</span> },
                      { key: "status", label: "Status", render: (op: Operator) => <StatusPill status={op.status} /> },
                      {
                        key: "actions",
                        label: "",
                        className: "text-right",
                        render: (op: Operator) => (
                          <Button variant="danger" size="sm" onClick={() => setRevokeTarget(op)} disabled={!isOwner || busy}>
                            Revoke
                          </Button>
                        ),
                      },
                    ]}
                    rows={operators}
                  />
                )}
              </div>
            </section>

            {/* ── (c) policy panel ── */}
            <Panel className="p-6 md:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <MicroLabel className="text-accent">execution policy</MicroLabel>
                  <h2 className="mt-2 font-display text-lg font-semibold tracking-tight text-ink">
                    Guardrails every operator inherits
                  </h2>
                </div>
                {policyDirty && <Badge tone="gold" dot>unsaved changes</Badge>}
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <Toggle
                  checked={policyDraft.confirmTransfers}
                  onChange={(v) => setPolicyDraft((p) => ({ ...p, confirmTransfers: v }))}
                  label="Require confirmation for transfers"
                  description="Owner co-signs any ownership movement initiated by an operator."
                />
                <Toggle
                  checked={policyDraft.allowExternalApis}
                  onChange={(v) => setPolicyDraft((p) => ({ ...p, allowExternalApis: v }))}
                  label="Allow external API calls"
                  description="Operators may exercise the external-api capability when declared."
                />
              </div>
              <div className="mt-7 grid gap-7 sm:grid-cols-2">
                <Slider
                  label="Rate limit"
                  value={policyDraft.rateLimit}
                  min={5}
                  max={600}
                  step={5}
                  format={(v) => `${v} calls/min`}
                  onChange={(v) => setPolicyDraft((p) => ({ ...p, rateLimit: v }))}
                />
                <Field label="Session TTL" hint="operator sessions">
                  <Select value={policyDraft.sessionTtl} onChange={(e) => setPolicyDraft((p) => ({ ...p, sessionTtl: e.target.value }))}>
                    <option value="1h">1 hour</option>
                    <option value="12h">12 hours</option>
                    <option value="24h">24 hours</option>
                    <option value="7d">7 days</option>
                  </Select>
                </Field>
              </div>
              <div className="mt-7 flex items-center gap-3 border-t border-line pt-6">
                <Button variant="primary" disabled={!policyDirty || !isOwner || busy} onClick={() => void applyPolicy()}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : "Apply policy"}
                </Button>
                <Button variant="ghost" disabled={!policyDirty} onClick={() => setPolicyDraft(policyApplied)}>
                  Revert
                </Button>
                <span className="micro ml-auto hidden !text-[8px] sm:inline">
                  applies to all {operators.length} operator{operators.length === 1 ? "" : "s"}
                </span>
              </div>
            </Panel>
          </div>

          {/* ── right rail: change log + doctrine ── */}
          <div className="space-y-6">
            <Panel className="p-6">
              <div className="flex items-center justify-between">
                <MicroLabel className="text-accent">permission change log</MicroLabel>
                <span className="font-mono text-xs text-faint">{log.length}</span>
              </div>
              <div className="mt-5 max-h-[420px] overflow-y-auto pr-1">
                {log.length === 0 ? (
                  <p className="py-6 text-center text-xs text-faint">Changes made in this session appear here.</p>
                ) : (
                  <Timeline events={log} />
                )}
              </div>
            </Panel>

            <Panel className="p-6">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="size-4 text-accent" />
                <span className="text-sm font-semibold text-ink">Authority doctrine</span>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted">
                NFT ownership grants <span className="text-ink">identity authority</span>. Agent execution
                requires explicit, revocable operator permissions — delegated here, scoped per capability,
                and enforced by the delegation contract at runtime.
              </p>
              <div className="mt-4 space-y-2 border-t border-line pt-4 font-mono text-[10px] leading-relaxed text-faint">
                <div>identity contract · 0x7A1f…a0D</div>
                <div>delegation contract · 0x9A3e…C0f3</div>
                <div>revocation delay · immediate</div>
              </div>
            </Panel>
          </div>
        </div>
      </div>

      {/* ── add operator modal ── */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} eyebrow="Operator delegation" title="Grant execution authority">
        <div className="space-y-5">
          <Field
            label="Operator address"
            required
            error={formTouched && !addressOk ? "Enter a valid address — 0x followed by 40 hex characters." : undefined}
            hint="wallet or contract"
          >
            <Input
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value.trim())}
              placeholder="0x…"
              className="font-mono text-[13px]"
            />
          </Field>
          <Field label="Role note" hint="optional">
            <Input value={newRole} onChange={(e) => setNewRole(e.target.value)} placeholder="e.g. Runner — production deployments" />
          </Field>
          <Field label="Scopes" required error={formTouched && !scopesOk ? "Select at least one scope." : undefined}>
            <div className="flex flex-wrap gap-2 pt-1">
              {SCOPES.map((s) => (
                <Chip
                  key={s}
                  active={newScopes.includes(s)}
                  onClick={() =>
                    setNewScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]))
                  }
                >
                  {s}
                </Chip>
              ))}
            </div>
          </Field>
          <Field
            label="Execution budget"
            required
            hint="calls per day"
            error={formTouched && !budgetOk ? "Enter a positive whole number of calls." : undefined}
          >
            <Input
              value={newBudget}
              onChange={(e) => setNewBudget(e.target.value)}
              placeholder="1000"
              inputMode="numeric"
              className="font-mono"
            />
          </Field>
          <div className="flex items-start gap-2.5 rounded-xl border border-line bg-raised/30 px-4 py-3">
            <UserCog className="mt-0.5 size-3.5 shrink-0 text-cyanx" />
            <p className="text-[11px] leading-relaxed text-faint">
              The operator signs with their own key. Scopes, budget and session TTL are enforced on-chain —
              revocation is immediate and cannot be vetoed by the operator.
            </p>
          </div>
          <div className="flex gap-3">
            <Button variant="secondary" full onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" full icon={busy ? <Loader2 className="size-4 animate-spin" /> : <WalletIcon className="size-4" />} onClick={() => void saveOperator()} disabled={busy}>
              Grant authority
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── revoke confirm ── */}
      <Modal
        open={!!revokeTarget}
        onClose={() => setRevokeTarget(null)}
        eyebrow="Revoke operator"
        title={revokeTarget ? "Withdraw all authority?" : undefined}
      >
        {revokeTarget && (
          <>
            <div className="flex items-center gap-3 rounded-xl border border-line bg-obsidian/50 p-4">
              <Identicon seed={revokeTarget.address} size={36} />
              <div className="min-w-0">
                <div className="truncate font-mono text-xs text-ink">{revokeTarget.address}</div>
                <div className="mt-0.5 truncate text-[11px] text-faint">{revokeTarget.role}</div>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted">
              All scopes ({revokeTarget.scopes.join(", ")}) and the execution budget are withdrawn
              immediately. In-flight sessions are terminated at the next block. The operator keeps no
              residual authority and can be re-granted later.
            </p>
            <div className="mt-6 flex gap-3">
              <Button variant="secondary" full onClick={() => setRevokeTarget(null)}>
                Keep operator
              </Button>
              <Button variant="danger" full onClick={() => void revoke(revokeTarget)} disabled={busy}>
                {busy ? "Revoking…" : "Revoke now"}
              </Button>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
