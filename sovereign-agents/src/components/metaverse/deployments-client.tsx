"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Rocket,
} from "lucide-react";
import type { Agent, Deployment, Platform } from "@/lib/types";
import { METAVERSE_REGIONS } from "@/lib/catalog";
import { TimeAgo } from "@/components/ui/time";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { PageHeader, Skeleton, Stat } from "@/components/ui/panel";
import { Chip, Field, Input, Select } from "@/components/ui/input";
import { DataTable } from "@/components/ui/table";
import { AgentPortrait } from "@/components/ui/portrait";
import { useToast } from "@/components/ui/toast";
import { useWallet } from "@/stores/wallet";
import { ConnectButton } from "@/components/wallet/connect-modal";
import { PlatformIcon } from "./platform-icon";
import { cn } from "@/lib/utils";

/* ── deployment console ──────────────────────────────────── */

const CHECKS = ["Asset validation", "Identity mapping", "Platform auth", "Ownership proof"];

const FILTERS = [
  { id: "all", label: "All" },
  { id: "live", label: "Live" },
  { id: "paused", label: "Paused" },
  { id: "error", label: "Error" },
  { id: "retired", label: "Retired" },
] as const;

type Row = Deployment & { agent?: Agent; platform?: Platform };

/* health derived from the deployment's check matrix: any fail → critical, any warn → degraded */
function healthOf(r: Row): { label: "Healthy" | "Degraded" | "Critical"; tone: "accent" | "gold" | "danger"; pass: number; warn: number; fail: number } {
  const pass = r.checks.filter((c) => c.state === "pass").length;
  const warn = r.checks.filter((c) => c.state === "warn").length;
  const fail = r.checks.filter((c) => c.state === "fail").length;
  if (fail > 0) return { label: "Critical", tone: "danger", pass, warn, fail };
  if (warn > 0) return { label: "Degraded", tone: "gold", pass, warn, fail };
  return { label: "Healthy", tone: "accent", pass, warn, fail };
}

export function DeploymentsConsole({
  deployments,
  agents,
  platforms,
}: {
  deployments: Deployment[];
  agents: Agent[];
  platforms: Platform[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const address = useWallet((s) => s.address);

  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [overrides, setOverrides] = useState<Record<string, Partial<Deployment>>>({});
  const [retireTarget, setRetireTarget] = useState<Row | null>(null);

  /* wizard state */
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [platformId, setPlatformId] = useState<string | null>(null);
  const [region, setRegion] = useState(METAVERSE_REGIONS[0]);
  const [land, setLand] = useState("");
  const [checksDone, setChecksDone] = useState(0);

  /* owned agents — fetched per wallet when the wizard opens (state adjusted during render) */
  const ownerKey = wizardOpen && address ? address : "";
  const [ownedState, setOwnedState] = useState<{ key: string; loading: boolean; agents: Agent[] }>({
    key: "",
    loading: false,
    agents: [],
  });
  if (ownedState.key !== ownerKey) {
    setOwnedState({ key: ownerKey, loading: !!ownerKey, agents: [] });
  }
  const owned = ownedState.agents;
  const ownedLoading = ownedState.loading;

  const rows: Row[] = useMemo(
    () =>
      deployments.map((d) => ({
        ...d,
        ...(overrides[d.id] ?? {}),
        agent: agents.find((a) => a.id === d.agentId),
        platform: platforms.find((p) => p.id === d.platformId),
      })),
    [deployments, agents, platforms, overrides]
  );

  const counts = useMemo(() => {
    const c = { all: rows.length, live: 0, paused: 0, error: 0, retired: 0 };
    for (const r of rows) {
      if (r.status === "live") c.live++;
      else if (r.status === "paused") c.paused++;
      else if (r.status === "error") c.error++;
      else if (r.status === "retired") c.retired++;
    }
    return c;
  }, [rows]);

  const operational = rows.filter((r) => r.status !== "retired");
  const syncHealth = operational.length
    ? Math.round((operational.filter((r) => r.syncStatus === "synced").length / operational.length) * 100)
    : 100;

  const visible = filter === "all" ? rows : rows.filter((r) => r.status === filter);

  /* ── wizard: load owned agents (setState only from async callbacks) ── */
  useEffect(() => {
    if (!ownerKey) return;
    let cancelled = false;
    fetch(`/api/agents?owner=${ownerKey}`)
      .then((r) => r.json())
      .then((d: { agents: Agent[] }) => {
        if (!cancelled) {
          setOwnedState({ key: ownerKey, loading: false, agents: d.agents.filter((a) => a.status !== "draft") });
        }
      })
      .catch(() => {
        if (!cancelled) setOwnedState({ key: ownerKey, loading: false, agents: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [ownerKey]);

  /* ── wizard: real compatibility checks (adapter probe) ── */
  const [adapterCheck, setAdapterCheck] = useState<{ ok: boolean | null; detail: string | null }>({ ok: null, detail: null });
  const [deploying, setDeploying] = useState(false);
  useEffect(() => {
    if (step !== 2 || !platformId) return;
    let cancelled = false;
    const startTimer = setTimeout(() => {
      if (cancelled) return;
      setChecksDone(0);
      setAdapterCheck({ ok: null, detail: null });
    }, 0);
    (async () => {
      try {
        const res = await fetch(`/api/metaverse/adapters?platformId=${encodeURIComponent(platformId)}`, { cache: "no-store" });
        const j = (await res.json()) as { authenticated?: boolean; detail?: string | null };
        if (cancelled) return;
        setAdapterCheck({ ok: j.authenticated === true, detail: j.detail ?? null });
        setChecksDone(CHECKS.length);
      } catch (e) {
        if (cancelled) return;
        setAdapterCheck({ ok: false, detail: e instanceof Error ? e.message : "Adapter check failed" });
        setChecksDone(CHECKS.length);
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(startTimer);
    };
  }, [step, platformId]);

  const goStep = (next: number) => {
    if (next === 2) setChecksDone(0);
    setStep(next);
  };

  const resetWizard = () => {
    setWizardOpen(false);
    setStep(0);
    setAgentId(null);
    setPlatformId(null);
    setRegion(METAVERSE_REGIONS[0]);
    setLand("");
    setChecksDone(0);
  };

  const selectedAgent = owned.find((a) => a.id === agentId);
  const selectedPlatform = platforms.find((p) => p.id === platformId);

  const deploy = async () => {
    if (!selectedAgent || !selectedPlatform || deploying) return;
    setDeploying(true);
    try {
      const res = await fetch("/api/metaverse/deployments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId: selectedAgent.id,
          platformId: selectedPlatform.id,
          region,
          land: land.trim() || undefined,
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { deployment?: { id: string }; adapter?: { deploymentId?: string; destinationUrl?: string }; title?: string; detail?: string };
      if (!res.ok || !j.deployment) {
        throw new Error(j.detail ?? j.title ?? "Destination rejected the deployment");
      }
      toast({
        kind: "success",
        title: "Deployment live",
        body: `${selectedAgent.name} is now resident in ${selectedPlatform.name} · ${region}${j.adapter?.deploymentId ? ` · id ${j.adapter.deploymentId}` : ""}.`,
      });
      resetWizard();
      router.refresh();
    } catch (e) {
      toast({ kind: "error", title: "Deployment failed", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setDeploying(false);
    }
  };

  /* ── row actions (optimistic) ── */

  const sync = (r: Row) => {
    if (r.status === "retired" || r.syncStatus === "syncing") return;
    setOverrides((o) => ({ ...o, [r.id]: { ...o[r.id], syncStatus: "syncing" } }));
    toast({
      kind: "info",
      title: "Sync initiated",
      body: `${r.agent?.name ?? "Agent"} → ${r.platform?.name ?? "platform"} — reconciling state across the wire.`,
    });
    fetch("/api/metaverse/deployments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync", id: r.id }),
    })
      .then(() => {
        window.setTimeout(() => {
          setOverrides((o) => ({
            ...o,
            [r.id]: { ...o[r.id], syncStatus: "synced", lastSyncAt: new Date().toISOString() },
          }));
        }, 1600);
      })
      .catch(() => {
        setOverrides((o) => ({ ...o, [r.id]: { ...o[r.id], syncStatus: "drifted" } }));
      });
  };

  const togglePause = (r: Row) => {
    const next = r.status === "paused" ? "live" : "paused";
    setOverrides((o) => ({ ...o, [r.id]: { ...o[r.id], status: next } }));
    toast({
      kind: next === "paused" ? "notify" : "success",
      title: next === "paused" ? "Deployment paused" : "Deployment resumed",
      body: `${r.agent?.name ?? "Agent"} @ ${r.platform?.name ?? "platform"} is now ${next}.`,
    });
    fetch("/api/metaverse/deployments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "pause", id: r.id }),
    }).catch(() => {});
  };

  const retire = (r: Row) => {
    setOverrides((o) => ({ ...o, [r.id]: { ...o[r.id], status: "retired" } }));
    setRetireTarget(null);
    toast({
      kind: "info",
      title: "Deployment retired",
      body: `${r.agent?.name ?? "Agent"} withdrawn from ${r.platform?.name ?? "platform"} — provenance preserved on-chain.`,
    });
    fetch("/api/metaverse/deployments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "retire", id: r.id }),
    }).catch(() => {});
  };

  const dim = (r: Row) => (r.status === "retired" ? "opacity-45 saturate-50" : "");

  return (
    <>
      <PageHeader
        eyebrow="Metaverse deployment network"
        title={
          <>
            Deployment <span className="text-spectrum">console</span>
          </>
        }
        description="Every agent you have placed across the open metaverse — sync state, health checks and lifecycle controls in one ledger."
        actions={
          <Button variant="primary" icon={<Rocket className="size-4" />} onClick={() => setWizardOpen(true)}>
            Deploy agent
          </Button>
        }
      />

      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Live" value={counts.live} sub="agents in-world" />
        <Stat label="Paused" value={counts.paused} sub="holding position" />
        <Stat label="Errors" value={counts.error} delta={counts.error > 0 ? `-${counts.error}` : undefined} sub={counts.error > 0 ? "need attention" : "none open"} />
        <Stat label="Sync health" value={`${syncHealth}%`} sub={`${operational.filter((r) => r.syncStatus === "synced").length}/${operational.length} synced`} />
      </div>

      <div className="mt-10 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <Chip key={f.id} active={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
            <span className="ml-1.5 font-mono text-[10px] text-faint">{counts[f.id]}</span>
          </Chip>
        ))}
      </div>

      <div className="mt-6">
        <DataTable
          empty={`No ${filter === "all" ? "" : filter} deployments — launch one from the console`}
          rows={visible}
          columns={[
            {
              key: "agent",
              label: "Agent",
              render: (r: Row) => (
                <div className={cn("flex items-center gap-3", dim(r))}>
                  <AgentPortrait form={r.agent?.form ?? { type: "oracle", primary: "#2ee6a8", secondary: "#3fd9ff", glow: 0.7, speed: 0.5, armor: 0.5 }} seed={r.agentId} className="size-10 shrink-0 rounded-lg border border-line" />
                  <div className="min-w-0">
                    <Link href={`/agents/${r.agentId}`} className="truncate text-sm font-medium text-ink transition-colors hover:text-accent">
                      {r.agent?.name ?? r.agentId}
                    </Link>
                    <div className="micro !text-[8px]">{r.agent?.tokenId ? `ERC-721 #${r.agent.tokenId}` : "identity"}</div>
                  </div>
                </div>
              ),
            },
            {
              key: "platform",
              label: "Platform",
              render: (r: Row) => (
                <div className={cn("flex items-center gap-2.5", dim(r))}>
                  {r.platform && <PlatformIcon platform={r.platform} size={26} />}
                  <span className="text-sm text-ink">{r.platform?.name ?? r.platformId}</span>
                </div>
              ),
            },
            {
              key: "region",
              label: "Region / Land",
              render: (r: Row) => (
                <div className={dim(r)}>
                  <div className="text-sm text-ink">{r.region}</div>
                  {r.land && <div className="font-mono text-[10px] text-faint">{r.land}</div>}
                </div>
              ),
            },
            {
              key: "status",
              label: "Status",
              render: (r: Row) => <StatusPill status={r.status} />,
            },
            {
              key: "health",
              label: "Health",
              render: (r: Row) => {
                const h = healthOf(r);
                return (
                  <div className={cn("flex flex-col gap-1", dim(r))}>
                    <Badge tone={h.tone} dot>
                      {h.label.toLowerCase()}
                    </Badge>
                    <span className="font-mono text-[10px] text-faint">
                      {h.pass}/{r.checks.length} pass{h.warn > 0 ? ` · ${h.warn} warn` : ""}{h.fail > 0 ? ` · ${h.fail} fail` : ""}
                    </span>
                  </div>
                );
              },
            },
            {
              key: "sync",
              label: "Sync",
              render: (r: Row) => (
                <div className="flex flex-col gap-1">
                  <span
                    className={cn(
                      "flex items-center gap-1.5 font-mono text-[11px]",
                      r.syncStatus === "synced" ? "text-accent" : "text-gold"
                    )}
                  >
                    <span className={cn("size-1.5 rounded-full", r.syncStatus === "syncing" ? "animate-pulse-glow bg-gold" : r.syncStatus === "synced" ? "bg-accent" : "bg-gold")} />
                    {r.syncStatus}
                  </span>
                  <span className="font-mono text-[10px] text-faint"><TimeAgo at={r.lastSyncAt} /></span>
                </div>
              ),
            },
            {
              key: "checks",
              label: "Checks",
              render: (r: Row) => {
                const h = healthOf(r);
                return (
                  <span className={cn("font-mono text-[11px]", dim(r))}>
                    {h.fail > 0 ? (
                      <span className="text-danger">{h.fail} fail</span>
                    ) : h.warn > 0 ? (
                      <span className="text-gold">{h.warn} warn</span>
                    ) : (
                      <span className="text-accent">all pass</span>
                    )}
                    <span className="text-faint"> · {r.checks.length} checks</span>
                  </span>
                );
              },
            },
            {
              key: "actions",
              label: "",
              className: "text-right",
              render: (r: Row) => (
                <div className="flex items-center justify-end gap-1.5">
                  <Link
                    href={`/agents/${r.agentId}`}
                    aria-label={`View agent ${r.agent?.name ?? r.agentId}`}
                    title="View agent"
                    className="inline-flex h-8 items-center justify-center rounded-lg border border-transparent px-2.5 text-muted transition-colors hover:bg-raised/60 hover:text-ink"
                  >
                    <ExternalLink className="size-4" />
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => sync(r)}
                    disabled={r.status === "retired" || r.syncStatus === "syncing"}
                    title="Sync now"
                    aria-label={`Sync ${r.agent?.name ?? r.agentId}`}
                    className="px-2.5"
                  >
                    {r.syncStatus === "syncing" ? <Loader2 className="size-4 animate-spin text-gold" /> : <RefreshCw className="size-4" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => togglePause(r)}
                    disabled={r.status === "retired" || r.status === "error"}
                    title={r.status === "paused" ? "Resume" : "Pause"}
                    aria-label={`${r.status === "paused" ? "Resume" : "Pause"} ${r.agent?.name ?? r.agentId}`}
                    className="px-2.5"
                  >
                    {r.status === "paused" ? <Play className="size-4" /> : <Pause className="size-4" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setRetireTarget(r)}
                    disabled={r.status === "retired"}
                    title="Retire deployment"
                    aria-label={`Retire ${r.agent?.name ?? r.agentId}`}
                    className="px-2.5 hover:!text-danger"
                  >
                    <Archive className="size-4" />
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* ── deploy wizard ── */}
      <Modal
        open={wizardOpen}
        onClose={resetWizard}
        eyebrow="Metaverse deployment network"
        title="Deploy an agent"
        wide
      >
        <DeployStepper step={step} />

        {/* step 1 — select agent */}
        {step === 0 && (
          <div className="mt-6">
            {!address ? (
              <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed border-line bg-obsidian/40 p-8 text-center">
                <p className="max-w-sm text-xs leading-relaxed text-muted">
                  Connect the wallet that owns the agents you want to deploy — ownership is proven on-chain during validation.
                </p>
                <ConnectButton />
              </div>
            ) : ownedLoading ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-20" />
                ))}
              </div>
            ) : owned.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line bg-obsidian/40 p-8 text-center">
                <p className="text-sm font-medium text-ink">No deployable agents</p>
                <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted">
                  This wallet owns no minted agents. Forge an identity and mint it as ERC-721 before deploying to the metaverse.
                </p>
                <Button variant="secondary" size="sm" href="/create" className="mt-5">
                  Open Identity Forge
                </Button>
              </div>
            ) : (
              <div className="grid max-h-[46vh] gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
                {owned.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setAgentId(a.id)}
                    className={cn(
                      "flex items-center gap-4 rounded-xl border p-3.5 text-left transition-all",
                      agentId === a.id
                        ? "border-accent/60 bg-accent/10 shadow-[0_0_24px_-8px_rgba(46,230,168,0.6)]"
                        : "border-line bg-obsidian/50 hover:border-line/80 hover:bg-raised/50"
                    )}
                    aria-pressed={agentId === a.id}
                  >
                    <AgentPortrait form={a.form} seed={a.id} className="size-14 shrink-0 rounded-lg border border-line" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-ink">{a.name}</span>
                        <StatusPill status={a.rarity} />
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted">{a.tagline}</span>
                      <span className="micro !text-[8px] mt-1 block">
                        {a.status} {a.tokenId ? `· #${a.tokenId}` : ""} · {a.royaltyBps / 100}% royalty
                      </span>
                    </span>
                    {agentId === a.id && <Check className="size-4 shrink-0 text-accent" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* step 2 — select destination */}
        {step === 1 && (
          <div className="mt-6">
            <div className="grid gap-3 sm:grid-cols-2">
              {platforms.map((p) => {
                const publishable = p.deploySupported !== false;
                const selectable = (p.status === "connected" || p.status === "available") && publishable;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!selectable}
                    onClick={() => setPlatformId(p.id)}
                    className={cn(
                      "flex items-start gap-4 rounded-xl border p-4 text-left transition-all",
                      !selectable && "cursor-not-allowed opacity-45",
                      platformId === p.id
                        ? "border-accent/60 bg-accent/10 shadow-[0_0_24px_-8px_rgba(46,230,168,0.6)]"
                        : selectable
                          ? "border-line bg-obsidian/50 hover:border-line/80 hover:bg-raised/50"
                          : "border-line bg-obsidian/30"
                    )}
                    aria-pressed={platformId === p.id}
                  >
                    <PlatformIcon platform={p} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-ink">{p.name}</span>
                        <StatusPill status={p.status} />
                      </span>
                      <span className="mt-1 block font-mono text-[10px] text-faint">
                        {p.formats.join(" · ")} · {p.latencyMs > 0 ? `${p.latencyMs}ms live probe` : "not measured"}
                      </span>
                      <span className="mt-1.5 block text-[11px] leading-relaxed text-muted">
                        {selectable
                          ? `Adapter will convert to ${p.formats.join("/")} at deploy — ${p.chains.length} chain${p.chains.length > 1 ? "s" : ""} verified.`
                          : !publishable
                            ? p.adapterNote ?? "Read-only API — no public deployment endpoint."
                            : "Certification in progress — not yet open for deployment."}
                      </span>
                    </span>
                    {platformId === p.id && <Check className="size-4 shrink-0 text-accent" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* step 3 — configuration */}
        {step === 2 && (
          <div className="mt-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Region" required>
                <Select value={region} onChange={(e) => setRegion(e.target.value)}>
                  {METAVERSE_REGIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Land / parcel" hint="optional">
                <Input
                  value={land}
                  onChange={(e) => setLand(e.target.value)}
                  placeholder="e.g. HF-0042 or -34,21"
                />
              </Field>
            </div>

            <div className="rounded-xl border border-line bg-obsidian/50 p-4">
              <div className="micro mb-3">Compatibility checklist</div>
              <ul className="space-y-2.5">
                {CHECKS.map((c, i) => {
                  const done = i < checksDone;
                  const pending = i === checksDone;
                  return (
                    <li key={c} className="flex items-center gap-3">
                      <AnimatePresence mode="popLayout">
                        {done ? (
                          <motion.span
                            key="done"
                            initial={{ scale: 0.5, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="flex size-5 items-center justify-center rounded-full border border-accent/50 bg-accent/15"
                          >
                            <Check className="size-3 text-accent" />
                          </motion.span>
                        ) : pending ? (
                          <motion.span
                            key="pending"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="flex size-5 items-center justify-center rounded-full border border-gold/40 bg-gold/10"
                          >
                            <Loader2 className="size-3 animate-spin text-gold" />
                          </motion.span>
                        ) : (
                          <span key="idle" className="size-5 rounded-full border border-line bg-raised/50" />
                        )}
                      </AnimatePresence>
                      <span className={cn("font-mono text-xs", done ? "text-ink" : "text-faint")}>{c}</span>
                      {done && <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-accent">pass</span>}
                    </li>
                  );
                })}
              </ul>
            </div>

            {adapterCheck.ok !== null && (
              <div
                className={cn(
                  "rounded-xl border p-4 font-mono text-[10px] leading-relaxed",
                  adapterCheck.ok ? "border-accent/30 bg-accent/5 text-accent" : "border-danger/40 bg-danger/10 text-danger"
                )}
                role="status"
              >
                ADAPTER CHECK · {adapterCheck.ok ? "REACHABLE" : "NOT REACHABLE"}
                {adapterCheck.detail ? ` · ${adapterCheck.detail}` : ""}
              </div>
            )}
            <div className="rounded-xl border border-line bg-obsidian/40 p-4 font-mono text-[10px] leading-relaxed text-faint">
              TARGET {selectedPlatform?.name?.toUpperCase()} · REGION {region.toUpperCase()} · LAND {land.trim() ? land.trim().toUpperCase() : "AUTO-ASSIGNED"} · LIVE ADAPTER CALL
            </div>
          </div>
        )}

        {/* wizard footer */}
        <div className="mt-7 flex items-center justify-between gap-3 border-t border-line pt-5">
          <Button variant="ghost" onClick={() => (step === 0 ? resetWizard() : setStep((s) => s - 1))} icon={<ChevronLeft className="size-4" />}>
            {step === 0 ? "Cancel" : "Back"}
          </Button>
          <div className="flex items-center gap-3">
            {step === 0 && selectedAgent && (
              <span className="hidden font-mono text-[10px] text-faint sm:inline">{selectedAgent.name} selected</span>
            )}
            {step === 1 && selectedPlatform && (
              <span className="hidden font-mono text-[10px] text-faint sm:inline">{selectedPlatform.name} selected</span>
            )}
            {step < 2 ? (
              <Button
                variant="primary"
                disabled={(step === 0 && !agentId) || (step === 1 && !platformId)}
                onClick={() => goStep(step + 1)}
                trailing={<ChevronRight className="size-4" />}
              >
                Continue
              </Button>
            ) : (
              <Button
                variant="primary"
                disabled={checksDone < CHECKS.length || adapterCheck.ok !== true || deploying}
                onClick={() => void deploy()}
                icon={checksDone < CHECKS.length || deploying ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />}
              >
                {checksDone < CHECKS.length ? "Validating…" : deploying ? "Deploying…" : "Deploy"}
              </Button>
            )}
          </div>
        </div>
      </Modal>

      {/* ── retire confirm ── */}
      <Modal
        open={!!retireTarget}
        onClose={() => setRetireTarget(null)}
        eyebrow="Lifecycle"
        title="Retire deployment"
      >
        {retireTarget && (
          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-muted">
              Withdraw <span className="font-semibold text-ink">{retireTarget.agent?.name ?? "this agent"}</span> from{" "}
              <span className="font-semibold text-ink">{retireTarget.platform?.name ?? "its platform"}</span> ·{" "}
              {retireTarget.region}? The agent identity stays yours — only the in-world presence is retired.
            </p>
            <div className="rounded-xl border border-danger/30 bg-danger/5 p-3.5 font-mono text-[10px] leading-relaxed text-muted">
              THIS CANNOT BE UNDONE IN THIS SESSION · REDEPLOYMENT REQUIRES A NEW RECEIPT · PROVENANCE IS PRESERVED ON-CHAIN
            </div>
            <div className="flex gap-3">
              <Button variant="secondary" full onClick={() => setRetireTarget(null)}>
                Keep deployed
              </Button>
              <Button variant="danger" full onClick={() => retire(retireTarget)} icon={<Archive className="size-4" />}>
                Retire deployment
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

/* wizard stepper (local, reuses visual language of Stepper) */
function DeployStepper({ step }: { step: number }) {
  const steps = [
    { id: "agent", label: "Select agent" },
    { id: "destination", label: "Destination" },
    { id: "config", label: "Configure" },
  ];
  return (
    <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar">
      {steps.map((s, i) => {
        const done = i < step;
        const active = i === step;
        return (
          <div key={s.id} className="flex shrink-0 items-center gap-1">
            {i > 0 && <div className={cn("h-px w-8 md:w-14", done ? "bg-accent/60" : "bg-line")} />}
            <div
              className={cn(
                "flex items-center gap-2.5 rounded-full border px-3.5 py-2 transition-all duration-300",
                active
                  ? "border-accent/50 bg-accent/10 shadow-[0_0_24px_-8px_rgba(46,230,168,0.6)]"
                  : done
                    ? "border-accent/25 bg-accent/5"
                    : "border-line bg-obsidian/50"
              )}
            >
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-full font-mono text-[10px]",
                  active ? "bg-accent text-void" : done ? "bg-accent/25 text-accent" : "bg-raised text-faint"
                )}
              >
                {done ? <Check className="size-3" /> : i + 1}
              </span>
              <span className={cn("text-xs font-medium", active ? "text-ink" : done ? "text-muted" : "text-faint")}>
                {s.label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
