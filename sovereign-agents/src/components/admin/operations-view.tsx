"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Megaphone, Plus, RotateCcw } from "lucide-react";
import type { Announcement, FeatureFlag } from "@/lib/types";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, SectionHeading } from "@/components/ui/panel";
import { DataTable } from "@/components/ui/table";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Slider, Textarea, Toggle } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonRows } from "@/components/ui/skeleton";
import { TimeAgo } from "@/components/ui/time";

interface NetworkRow {
  key: string;
  name: string;
  shortName: string;
  color: string;
  status: { ok: boolean; blockNumber: number | null; gasGwei: number | null; latencyMs: number | null; error: string | null };
  deployment: { deployed: boolean };
  price: number | null;
}

interface HealthPayload {
  status: string;
  uptimeSec: number;
  persistence: { state: string; postgres: { enabled: boolean; ok: boolean }; redis: { enabled: boolean; ok: boolean } };
  chain: { chainId: number; name: string; deployed: boolean; rpcOk: boolean; blockNumber: number | null; indexer: { enabled: boolean; lastBlock: number | null; eventCount: number } | null };
  data: { agents: number; listings: number; deployments: number; txs: number; pendingModeration: number };
}

interface MetricsPayload {
  exchange: { activeListings: number; auctions: number; salesTotal: number; salesVolumeEth: number };
  activity: { last24h: number; eventsPerHour: number };
  network: { platforms: number; connectedPlatforms: number; liveDeployments: number; avgLatencyMs: number };
  community: { reviews: number; avgRating: number; openQuestions: number };
  ops: { pendingModeration: number; activeFlags: number; apiKeys: number };
  telemetry: {
    enabled: boolean;
    endpoint: string;
    protocol: string;
    totalBatches: number;
    totalSpans: number;
    rejectedBatches: number;
    errorSpans: number;
    lastReceivedAt: string | null;
    services: string[];
    avgDurationMs: number;
  };
}

interface Job {
  id: string;
  name: string;
  status: "active" | "queued" | "failed";
  lastRun: string; // precomputed relative label — no current-time reads during render
  duration: string;
  retries: number;
}

const ANNOUNCEMENT_KIND_TONE: Record<Announcement["kind"], "cyan" | "accent" | "gold"> = {
  info: "cyan",
  success: "accent",
  warning: "gold",
};

export function AdminOperations() {
  const { toast } = useToast();
  const health = useApi<HealthPayload>("/api/health");
  const metrics = useApi<MetricsPayload>("/api/metrics");
  const networkDir = useApi<{ networks: NetworkRow[] }>("/api/networks");
  const networks = networkDir.data?.networks ?? [];
  const indexerLast = health.data?.chain.indexer?.lastBlock ?? null;
  const chainHead = health.data?.chain.blockNumber ?? null;
  const indexerLag = indexerLast !== null && chainHead !== null ? Math.max(0, chainHead - indexerLast) : null;
  const audit = useApi<{ entries: import("@/lib/types").AuditEntry[] }>("/api/audit?limit=200");
  const audits = audit.data?.entries ?? [];

  /* Job rows are derived from live subsystem probes — no fabricated durations or schedules. */
  const jobs: Job[] = useMemo(() => {
    const h = health.data;
    const m = metrics.data;
    const idx = h?.chain.indexer;
    const lastAudit = audits[0];
    return [
      {
        id: "jb-indexer",
        name: "Blockchain event indexer",
        status: !idx ? "queued" : idx.enabled ? (indexerLag !== null && indexerLag > 60 ? "failed" : "active") : "queued",
        lastRun: idx?.lastBlock ? `block #${idx.lastBlock}` : "no events",
        duration: idx ? `${idx.eventCount} events` : "—",
        retries: 0,
      },
      {
        id: "jb-persistence",
        name: "Postgres / Redis persistence",
        status: h?.persistence.postgres.ok || h?.persistence.redis.ok ? "active" : h?.persistence.postgres.enabled || h?.persistence.redis.enabled ? "failed" : "queued",
        lastRun: h ? `state: ${h.persistence.state}` : "—",
        duration: `pg ${h?.persistence.postgres.ok ? "ok" : h?.persistence.postgres.enabled ? "error" : "off"} · redis ${h?.persistence.redis.ok ? "ok" : h?.persistence.redis.enabled ? "error" : "off"}`,
        retries: 0,
      },
      {
        id: "jb-moderation",
        name: "Moderation queue",
        status: (m?.ops.pendingModeration ?? h?.data.pendingModeration ?? 0) > 0 ? "queued" : "active",
        lastRun: `${m?.ops.pendingModeration ?? h?.data.pendingModeration ?? 0} pending`,
        duration: lastAudit ? `last audit ${new Date(lastAudit.at).toISOString().slice(0, 10)}` : "no audit yet",
        retries: 0,
      },
      {
        id: "jb-network",
        name: "Network RPC checks",
        status: networks.length === 0 ? "queued" : networks.every((n) => n.status.ok) ? "active" : "failed",
        lastRun: `${networks.filter((n) => n.status.ok).length}/${networks.length} reachable`,
        duration: networks.length ? `${Math.max(...networks.map((n) => n.status.latencyMs ?? 0))}ms max` : "—",
        retries: 0,
      },
      {
        id: "jb-otlp",
        name: "OTLP collector",
        status: m?.telemetry.enabled ? (m.telemetry.rejectedBatches > 0 ? "failed" : "active") : "queued",
        lastRun: m?.telemetry.lastReceivedAt ? `${m.telemetry.totalSpans} spans received` : "awaiting spans",
        duration: m?.telemetry.endpoint || "not configured",
        retries: 0,
      },
    ];
  }, [health.data, metrics.data, networks, audits, indexerLag]);

  const refreshJobs = () => {
    health.refetch();
    metrics.refetch();
    networkDir.refetch();
    audit.refetch();
    toast({ kind: "info", title: "Refreshing subsystem status", body: "Re-probing health, metrics, networks and audit log." });
  };

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Ops center"
        title="Operations"
        description="Live infrastructure metrics, background jobs, feature flags, platform announcements and error monitoring."
        actions={<StatusPill status="active" />}
      />

      {/* services grid */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Infrastructure" title="Services" className="max-w-lg" />
        <div className="grid gap-4 md:grid-cols-3">
          <Panel className="p-5">
            <div className="micro">Indexer lag</div>
            <div className="mt-2 font-display text-2xl font-semibold text-ink">{health.loading ? "…" : indexerLag === null ? "—" : `${indexerLag} blocks`}</div>
            <div className="mt-1.5 text-xs text-faint">
              {indexerLast !== null ? `last indexed block ${indexerLast}` : "no indexed events yet"}
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-accent" style={{ width: indexerLag === null ? "4%" : indexerLag < 5 ? "92%" : indexerLag < 50 ? "64%" : "28%" }} />
            </div>
          </Panel>
          <Panel className="p-5">
            <div className="micro">Events (24h)</div>
            <div className="mt-2 font-display text-2xl font-semibold text-gold">{metrics.loading ? "…" : (metrics.data?.activity.last24h ?? 0)}</div>
            <div className="mt-1.5 text-xs text-faint">≈ {metrics.data?.activity.eventsPerHour ?? 0} events / hour</div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, (metrics.data?.activity.last24h ?? 0) * 4)}%` }} />
            </div>
          </Panel>
          <Panel className="p-5">
            <div className="micro">Persistence</div>
            <div className="mt-2 font-display text-2xl font-semibold text-ink">
              {health.loading ? "…" : health.data?.persistence.state === "postgres" ? "Postgres" : health.data?.persistence.state === "redis" ? "Redis" : "File"}
            </div>
            <div className="mt-1.5 text-xs text-faint">
              Postgres {health.data?.persistence.postgres.ok ? "ok" : health.data?.persistence.postgres.enabled ? "error" : "off"} · Redis {health.data?.persistence.redis.ok ? "ok" : health.data?.persistence.redis.enabled ? "error" : "off"}
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full w-full rounded-full bg-accent" />
            </div>
          </Panel>
          <Panel className="p-5">
            <div className="micro">OTLP collector</div>
            <div className="mt-2 font-display text-2xl font-semibold text-ink">
              {metrics.loading ? "..." : metrics.data?.telemetry.totalSpans ?? 0}
            </div>
            <div className="mt-1.5 text-xs text-faint">
              {metrics.data?.telemetry.enabled ? `${metrics.data.telemetry.protocol} · ${metrics.data.telemetry.services.length} service(s)` : "collector endpoint not configured"}
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-cyanx" style={{ width: metrics.data?.telemetry.enabled ? "100%" : "8%" }} />
            </div>
          </Panel>
        </div>

        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <div className="micro mb-4">Network RPC status</div>
            <span className="font-mono text-[10px] text-faint">{networks.filter((n) => n.status.ok).length} / {networks.length} reachable</span>
          </div>
          {networkDir.loading ? (
            <div className="h-16 animate-pulse rounded-lg bg-raised/70" />
          ) : networks.length === 0 ? (
            <p className="text-sm text-faint">Network directory unavailable.</p>
          ) : (
            <div className="space-y-4">
              {networks.map((p) => {
                const healthPct = p.status.ok ? 100 : 0;
                return (
                  <div key={p.key} className="flex flex-wrap items-center gap-4">
                    <span className="w-40 shrink-0 truncate text-sm font-medium text-ink">{p.name}</span>
                    <div className="min-w-[160px] flex-1">
                      <div className="h-1.5 overflow-hidden rounded-full bg-raised">
                        <div className={`h-full rounded-full ${healthPct === 100 ? "bg-accent" : "bg-danger"}`} style={{ width: healthPct === 100 ? "100%" : "8%" }} />
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-faint">
                        {p.status.ok ? `block #${p.status.blockNumber ?? "—"} · gas ${p.status.gasGwei !== null ? `${p.status.gasGwei.toFixed(3)} gwei` : "—"}` : p.status.error ?? "unreachable"}
                        {p.deployment.deployed ? " · contracts deployed" : ""}
                      </div>
                    </div>
                    <span className={`font-mono text-xs ${healthPct === 100 ? "text-accent" : "text-danger"}`}>{p.status.ok ? "online" : "offline"}</span>
                    <span className="font-mono text-xs text-muted">{p.status.latencyMs !== null ? `${p.status.latencyMs}ms` : "—"}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </section>

      {/* background jobs */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Schedulers" title="Background jobs" className="max-w-lg" />
        <div className="scroll-region" tabIndex={0} role="region" aria-label="Background jobs table — scroll horizontally to see all columns">
          <DataTable
            empty="No jobs scheduled"
            rows={jobs}
            columns={[
              { key: "job", label: "Job", render: (j: Job) => <span className="text-sm font-medium text-ink">{j.name}</span> },
              { key: "status", label: "Status", render: (j: Job) => <StatusPill status={j.status} /> },
              { key: "last", label: "Last run", render: (j: Job) => <span className="font-mono text-[11px] text-muted">{j.lastRun}</span> },
              { key: "duration", label: "Duration", render: (j: Job) => <span className="font-mono text-xs text-muted">{j.duration}</span> },
              { key: "retries", label: "Retries", render: (j: Job) => <span className={`font-mono text-xs ${j.retries > 0 ? "text-gold" : "text-faint"}`}>{j.retries}</span> },
              {
                key: "actions",
                label: "Actions",
                className: "text-right",
                render: (j: Job) => (
                  <div className="flex justify-end">
                    {j.status === "failed" && (
                      <Button size="sm" variant="outline" icon={<RotateCcw className="size-3.5" />} onClick={refreshJobs}>
                        Re-check
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      </section>

      <FeatureFlagsSection />

      <AnnouncementsSection />

      {/* audit monitoring (live) */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Observability" title="Recent operator events" className="max-w-lg" />
        <Panel className="p-5">
          <div className="flex items-center justify-between">
            <div className="micro">Audit events</div>
            <span className="font-mono text-xs text-accent">{audits.length} records</span>
          </div>
          {audit.loading ? (
            <div className="mt-4 h-20 animate-pulse rounded-lg bg-raised/70" />
          ) : audits.length === 0 ? (
            <p className="mt-6 text-xs text-faint">No audit events recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-3 border-t border-line/60 pt-4">
              {audits.slice(0, 8).map((e) => (
                <div key={e.id} className="flex items-start gap-3">
                  <span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${e.severity === "critical" ? "bg-danger" : e.severity === "warn" ? "bg-gold" : "bg-cyanx"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-relaxed text-muted">
                      <span className="font-medium text-ink">{e.action}</span> — {e.target}
                    </p>
                    <span className="mt-1 block font-mono text-[10px] text-faint">
                      {e.category} · {e.severity} · <TimeAgo at={e.at} />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </section>
    </div>
  );
}

/* ── feature flags — live via /api/feature-flags, PATCH toggle + debounced rollout ── */

function FeatureFlagsSection() {
  const { toast } = useToast();
  const flags = useApi<{ flags: FeatureFlag[] }>("/api/feature-flags");
  /* optimistic client-side overrides layered over the fetched state */
  const [overrides, setOverrides] = useState<Record<string, { enabled?: boolean; rollout?: number }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => () => {
    for (const t of Object.values(timers.current)) clearTimeout(t);
  }, []);

  const merged = useMemo(
    () =>
      (flags.data?.flags ?? []).map((f) => ({
        ...f,
        ...(overrides[f.key] ?? {}),
      })),
    [flags.data, overrides]
  );

  const patchFlag = async (key: string, patch: { enabled?: boolean; rollout?: number }) => {
    const res = await fetch("/api/feature-flags", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, ...patch }),
    });
    if (!res.ok) {
      const p = (await res.json().catch(() => ({}))) as { title?: string };
      toast({ kind: "error", title: p.title ?? "Flag update failed", body: `Could not update ${key} — restoring previous state.` });
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      return;
    }
    flags.refetch();
  };

  const toggleFlag = (f: FeatureFlag & { enabled?: boolean }) => {
    const next = !(f.enabled ?? false);
    setOverrides((prev) => ({ ...prev, [f.key]: { ...prev[f.key], enabled: next } }));
    setBusy(f.key);
    toast({
      kind: next ? "success" : "info",
      title: `${f.label} ${next ? "enabled" : "disabled"}`,
      body: `Feature flag broadcast to all regions — propagation under 30s.`,
    });
    void patchFlag(f.key, { enabled: next }).finally(() => setBusy(null));
  };

  const changeRollout = (f: FeatureFlag & { rollout?: number }, value: number) => {
    /* instant local feedback, debounced server write */
    setOverrides((prev) => ({ ...prev, [f.key]: { ...prev[f.key], rollout: value } }));
    clearTimeout(timers.current[f.key]);
    timers.current[f.key] = setTimeout(() => {
      void patchFlag(f.key, { rollout: value });
    }, 600);
  };

  return (
    <section className="space-y-4" aria-label="Feature flags">
      <SectionHeading
        eyebrow="Toggles"
        title="Feature flags"
        description="Kill switches and progressive rollouts served from the flag service — enable, disable and stage traffic percentage per flag."
        className="max-w-lg"
      />
      {flags.loading && !flags.data ? (
        <SkeletonRows count={4} />
      ) : merged.length === 0 ? (
        <EmptyState title="No feature flags" body="The flag service returned no flags — try refreshing." />
      ) : (
        <div className="space-y-3">
          {merged.map((f) => (
            <Panel key={f.key} className="p-5">
              <Toggle
                label={f.label}
                description={f.description}
                checked={f.enabled ?? false}
                disabled={busy === f.key}
                onChange={() => toggleFlag(f)}
              />
              <div className="mt-4 border-t border-line/60 pt-4">
                <Slider
                  label={`Rollout — ${f.key}`}
                  value={f.rollout ?? 0}
                  onChange={(v) => changeRollout(f, v)}
                  min={0}
                  max={100}
                  step={1}
                  format={(v) => `${v}% of traffic`}
                />
                <p className="mt-2 font-mono text-[10px] text-faint">
                  {f.enabled ? "live" : "off"} · {f.rollout ?? 0}% cohort · changes persist after ~600ms debounce
                </p>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </section>
  );
}

/* ── announcements — live via /api/announcements, PATCH active + POST create ── */

interface AnnouncementDraft {
  title: string;
  body: string;
  kind: Announcement["kind"];
  ctaLabel: string;
  ctaHref: string;
}

const EMPTY_DRAFT: AnnouncementDraft = { title: "", body: "", kind: "info", ctaLabel: "", ctaHref: "" };

function AnnouncementsSection() {
  const { toast } = useToast();
  const feed = useApi<{ announcements: Announcement[] }>("/api/announcements?all=1");
  const [activeOverrides, setActiveOverrides] = useState<Record<string, boolean>>({});
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState<AnnouncementDraft>(EMPTY_DRAFT);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const merged = useMemo(
    () => (feed.data?.announcements ?? []).map((a) => ({ ...a, active: activeOverrides[a.id] ?? a.active })),
    [feed.data, activeOverrides]
  );

  const toggleActive = (a: Announcement & { active: boolean }) => {
    const next = !a.active;
    setActiveOverrides((prev) => ({ ...prev, [a.id]: next }));
    toast({
      kind: next ? "success" : "info",
      title: next ? "Announcement live" : "Announcement hidden",
      body: `"${a.title}" is now ${next ? "visible" : "hidden"} across the platform banner.`,
    });
    fetch("/api/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: a.id, active: next }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const p = (await res.json().catch(() => ({}))) as { title?: string };
          toast({ kind: "error", title: p.title ?? "Update failed", body: "Could not change announcement state — restoring." });
          setActiveOverrides((prev) => ({ ...prev, [a.id]: !next }));
        }
      })
      .catch(() => {
        toast({ kind: "error", title: "Network error", body: "Could not reach the announcements service — restoring." });
        setActiveOverrides((prev) => ({ ...prev, [a.id]: !next }));
      });
  };

  const submit = async () => {
    if (pending) return;
    const title = draft.title.trim();
    const body = draft.body.trim();
    if (title.length < 4) {
      setFormError("Title must be at least 4 characters.");
      return;
    }
    if (body.length < 10) {
      setFormError("Body must be at least 10 characters.");
      return;
    }
    const hasCta = draft.ctaLabel.trim().length > 0 || draft.ctaHref.trim().length > 0;
    if (hasCta && (draft.ctaLabel.trim().length === 0 || !draft.ctaHref.trim().startsWith("/"))) {
      setFormError("A CTA needs both a label and an internal href starting with /.");
      return;
    }
    setFormError(null);
    setPending(true);
    try {
      const res = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          body,
          kind: draft.kind,
          ctaLabel: hasCta ? draft.ctaLabel.trim() : undefined,
          ctaHref: hasCta ? draft.ctaHref.trim() : undefined,
        }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string };
        setFormError(p.title ?? "The announcement was rejected by the server.");
        setPending(false);
        return;
      }
      toast({
        kind: "success",
        title: "Announcement published",
        body: `"${title}" is live on the platform banner and pushed to notification streams.`,
      });
      setDraft(EMPTY_DRAFT);
      setComposerOpen(false);
      feed.refetch();
    } catch {
      setFormError("Network error — could not publish the announcement.");
    }
    setPending(false);
  };

  return (
    <section className="space-y-4" aria-label="Announcements">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionHeading
          eyebrow="Broadcast"
          title="Announcements"
          description="Platform-wide banner messages — publish, pause and restore, with optional call-to-action links."
          className="max-w-lg"
        />
        <Button variant="primary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => setComposerOpen(true)}>
          New announcement
        </Button>
      </div>

      {feed.loading && !feed.data ? (
        <SkeletonRows count={3} />
      ) : merged.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="size-6" />}
          title="No announcements"
          body="Nothing has been broadcast yet — publish the first platform announcement."
          action={
            <Button variant="secondary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => setComposerOpen(true)}>
              New announcement
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {merged.map((a) => (
            <Panel key={a.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={ANNOUNCEMENT_KIND_TONE[a.kind]}>{a.kind}</Badge>
                    <span className="text-sm font-semibold text-ink">{a.title}</span>
                    {!a.active && <Badge tone="neutral">hidden</Badge>}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{a.body}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[10px] text-faint">
                    <span>{a.id}</span>
                    <span aria-hidden="true">·</span>
                    <TimeAgo at={a.at} />
                    {a.cta && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-cyanx">
                          cta → {a.cta.label} ({a.cta.href})
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="w-full max-w-[220px] shrink-0">
                  <Toggle
                    label={a.active ? "Live" : "Hidden"}
                    description={a.active ? "Visible in the platform banner." : "Hidden from users — restore anytime."}
                    checked={a.active}
                    onChange={() => toggleActive(a)}
                  />
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}

      <Modal
        open={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setFormError(null);
        }}
        eyebrow="Broadcast"
        title="New announcement"
      >
        <div className="space-y-5">
          <Field label="Title" required hint="max 120 chars">
            <Input
              value={draft.title}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
              placeholder="Metaverse Gateways v2 are live"
              maxLength={120}
            />
          </Field>
          <Field label="Body" required hint="max 600 chars">
            <Textarea
              value={draft.body}
              onChange={(e) => setDraft((d) => ({ ...d, body: e.target.value }))}
              placeholder="What should every sovereign know right now?"
              maxLength={600}
            />
          </Field>
          <Field label="Kind">
            <Select value={draft.kind} onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value as Announcement["kind"] }))}>
              <option value="info">info — neutral notice</option>
              <option value="success">success — positive milestone</option>
              <option value="warning">warning — caution / maintenance</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="CTA label" hint="optional">
              <Input
                value={draft.ctaLabel}
                onChange={(e) => setDraft((d) => ({ ...d, ctaLabel: e.target.value }))}
                placeholder="View destinations"
                maxLength={40}
              />
            </Field>
            <Field label="CTA href" hint="must start with /">
              <Input
                value={draft.ctaHref}
                onChange={(e) => setDraft((d) => ({ ...d, ctaHref: e.target.value }))}
                placeholder="/metaverse/destinations"
              />
            </Field>
          </div>
          {formError && (
            <p role="alert" className="text-xs text-danger">
              {formError}
            </p>
          )}
          <div className="flex gap-3">
            <Button variant="ghost" full onClick={() => setComposerOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" full disabled={pending} onClick={() => void submit()} icon={pending ? <Loader2 className="size-4 animate-spin" /> : <Megaphone className="size-4" />}>
              {pending ? "Publishing…" : "Publish announcement"}
            </Button>
          </div>
          <p className="font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-faint">
            New announcements go live immediately and trigger a notification to active wallets.
          </p>
        </div>
      </Modal>
    </section>
  );
}
