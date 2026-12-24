"use client";

import { useMemo } from "react";
import { AlertTriangle, Flag, RefreshCw, ShieldCheck } from "lucide-react";
import type { ActivityEvent, ModerationItem } from "@/lib/types";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, SectionHeading, Skeleton, Stat } from "@/components/ui/panel";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AddressChip } from "@/components/ui/address";
import { AreaChart } from "@/components/ui/area-chart";
import { SkeletonRows } from "@/components/ui/skeleton";
import { TimeAgo } from "@/components/ui/time";

interface ListingRow { id: string }
interface PlatformStats { platform: { agents: number; creators: number; volumeEth: number; deployments: number; floors: number } }

interface HealthPayload {
  status: string;
  uptimeSec: number;
  version: string;
  node: string;
  memory: { heapUsedMb: number; rssMb: number };
  data: { agents: number; listings: number; collections: number; creators: number; reviews: number; questions: number; deployments: number; pendingModeration: number };
}

interface MetricsPayload {
  exchange: { activeListings: number; auctions: number; topOfferEth: number; salesTotal: number; salesVolumeEth: number };
  activity: { last24h: number; eventsPerHour: number };
  network: { platforms: number; connectedPlatforms: number; liveDeployments: number; avgLatencyMs: number };
  community: { reviews: number; avgRating: number; openQuestions: number };
  ops: { pendingModeration: number; activeFlags: number; apiKeys: number };
}

/* ── live system health — /api/health + /api/metrics + activity feed ── */

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m ${sec % 60}s`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

function SystemHealthPanel() {
  const health = useApi<HealthPayload>("/api/health");
  const metrics = useApi<MetricsPayload>("/api/metrics");
  const activity = useApi<{ activity: ActivityEvent[] }>("/api/activity?limit=240");

  const refreshing = health.loading || metrics.loading;

  /* bucket the event feed into 24 hourly buckets for the activity chart */
  const hourly = useMemo(() => {
    const events = activity.data?.activity ?? [];
    if (events.length === 0) return [];
    const times = events.map((e) => +new Date(e.at)).filter((t) => !Number.isNaN(t));
    if (times.length === 0) return [];
    const now = Math.max(...times); // pure: derived from data, not wall clock
    const hour = 3_600_000;
    const end = Math.ceil(now / hour) * hour;
    const buckets = new Map<number, number>();
    for (let i = 23; i >= 0; i--) buckets.set(end - i * hour, 0);
    for (const e of events) {
      const t = +new Date(e.at);
      if (Number.isNaN(t)) continue;
      const slot = Math.ceil(t / hour) * hour;
      if (buckets.has(slot)) buckets.set(slot, (buckets.get(slot) ?? 0) + 1);
    }
    return [...buckets.entries()].map(([t, v]) => ({ t, v }));
  }, [activity.data]);

  const ok = health.data?.status === "ok";
  const h = health.data;
  const m = metrics.data;

  return (
    <section className="space-y-4" aria-label="Live system health">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading eyebrow="Health" title="Live system health" className="max-w-lg" />
        <div className="flex items-center gap-3">
          {h && (
            <span className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em]">
              <span
                aria-hidden="true"
                className={ok ? "size-2 rounded-full bg-accent animate-pulse-glow" : "size-2 rounded-full bg-danger"}
              />
              <span className={ok ? "text-accent" : "text-danger"}>{ok ? "operational" : h.status}</span>
            </span>
          )}
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} />}
            disabled={refreshing}
            onClick={() => {
              health.refetch();
              metrics.refetch();
              activity.refetch();
            }}
            aria-label="Refresh system health"
          >
            Refresh
          </Button>
        </div>
      </div>

      {refreshing && !h ? (
        <SkeletonRows count={2} />
      ) : !h ? (
        <Panel className="p-5 text-sm text-muted">System health is unavailable — the liveness probe could not be reached.</Panel>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          <Stat label="Uptime" value={formatUptime(h.uptimeSec)} sub={`v${h.version} · ${h.node}`} />
          <Stat label="Heap" value={`${h.memory.heapUsedMb} MB`} sub={`rss ${h.memory.rssMb} MB`} />
          <Stat label="Agents" value={h.data.agents} sub={`${h.data.creators} creators`} />
          <Stat label="Listings" value={h.data.listings} sub={`${h.data.collections} collections`} />
          <Stat label="Deployments" value={h.data.deployments} sub={m ? `${m.network.liveDeployments} live` : "—"} />
          <Stat label="Live deployments" value={m?.network.liveDeployments ?? "—"} sub={`${m?.network.connectedPlatforms ?? "—"}/${m?.network.platforms ?? "—"} platforms`} />
          <Stat label="Avg adapter latency" value={m ? (m.network.avgLatencyMs > 0 ? `${m.network.avgLatencyMs} ms` : "—") : "—"} sub="live probe round-trip" />
          <Stat label="Pending moderation" value={m?.ops.pendingModeration ?? h.data.pendingModeration} sub={`${m?.ops.activeFlags ?? "—"} flags active`} />
          <Stat label="Avg rating" value={m ? `${m.community.avgRating} / 5` : "—"} sub={`${m?.community.reviews ?? h.data.reviews} reviews`} />
          <Stat label="Activity · 24h" value={m?.activity.last24h ?? "—"} sub={`≈ ${m?.activity.eventsPerHour ?? "—"} events/hour`} />
        </div>
      )}

      <Panel className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="micro">Network activity</div>
            <p className="mt-1 text-xs text-faint">Platform events per hour, last 24 hours — mints, listings, offers, sales, deploys and licenses combined.</p>
          </div>
          {m && (
            <Badge tone="cyan" className="shrink-0">
              {m.activity.last24h} events / 24h
            </Badge>
          )}
        </div>
        <div className="mt-4">
          {activity.loading && !activity.data ? (
            <Skeleton className="h-40" />
          ) : hourly.length >= 2 ? (
            <AreaChart
              data={hourly}
              height={150}
              color="#2ee6a8"
              formatValue={(v) => `${v} events`}
              ariaLabel="Area chart of platform events per hour over the last 24 hours"
            />
          ) : (
            <p className="py-8 text-center text-xs text-faint">No platform activity recorded yet.</p>
          )}
        </div>
      </Panel>
    </section>
  );
}

export function AdminOverview() {
  const { toast } = useToast();
  const listings = useApi<{ listings: ListingRow[] }>("/api/marketplace/listings?status=active");
  const analytics = useApi<PlatformStats>("/api/analytics");
  const metrics = useApi<MetricsPayload>("/api/metrics");
  const moderation = useApi<{ items: ModerationItem[] }>("/api/moderation?status=pending");
  const health = useApi<HealthPayload>("/api/health");

  const platform = analytics.data?.platform;
  const pending = moderation.data?.items ?? [];
  const listingCount = listings.data?.listings.length ?? 0;

  /* real alerts derived from live data — only shown when there is something to say */
  const alerts: { id: string; severity: "warn" | "critical" | "info"; text: string }[] = [];
  if (health.data && health.data.status !== "ok") {
    alerts.push({ id: "al-health", severity: "critical", text: `Health probe is reporting "${health.data.status}".` });
  }
  if (pending.length > 0) {
    alerts.push({ id: "al-mod", severity: "warn", text: `${pending.length} moderation report${pending.length === 1 ? "" : "s"} awaiting review.` });
  }
  if (alerts.length === 0) {
    alerts.push({ id: "al-ok", severity: "info", text: "No active platform alerts." });
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Operations"
        title="System overview"
        description="Real-time platform health, marketplace supervision and moderation — the console behind the constellation."
        actions={
          <div className="flex items-center gap-2">
            <StatusPill status={health.data?.status === "ok" ? "active" : "pending"} />
            <MicroLabel>
              {metrics.data ? `${metrics.data.ops.pendingModeration} pending moderation` : "loading metrics"}
            </MicroLabel>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Stat label="Agents minted" value={platform?.agents ?? "—"} sub={`${platform?.creators ?? "—"} creators`} />
        <Stat label="Exchange volume" value={platform ? `${platform.volumeEth} ETH` : "—"} sub="lifetime sales" />
        {listings.loading && !listings.data ? (
          <Skeleton className="h-[108px]" />
        ) : (
          <Stat label="Active listings" value={listingCount} sub="on exchange" />
        )}
        <Stat label="Live deployments" value={platform?.deployments ?? "—"} sub="in metaverse" />
        <Stat label="Pending moderation" value={metrics.data?.ops.pendingModeration ?? pending.length} sub="awaiting review" />
      </div>

      <SystemHealthPanel />

      <div className="grid gap-6 xl:grid-cols-2">
        {/* moderation queue */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SectionHeading eyebrow="Trust & safety" title="Moderation queue" className="max-w-lg" />
            <Button href="/admin/moderation" size="sm" variant="secondary" icon={<ShieldCheck className="size-3.5" />}>
              Open queue
            </Button>
          </div>
          <Panel className="divide-y divide-line/60">
            {moderation.loading && !moderation.data ? (
              <div className="p-4">
                <SkeletonRows count={3} />
              </div>
            ) : pending.length === 0 ? (
              <div className="p-6 text-center text-sm text-faint">No pending reports.</div>
            ) : (
              pending.slice(0, 4).map((r) => (
                <div key={r.id} className="flex flex-wrap items-center gap-3 p-4">
                  <Flag className="size-4 shrink-0 text-gold" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="gold">{r.kind}</Badge>
                      <span className="font-mono text-[10px] text-faint">
                        <TimeAgo at={r.reportedAt} />
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">
                      {r.reason} — target <span className="font-mono text-cyanx">{r.refLabel}</span>
                    </p>
                    <div className="mt-1.5"><AddressChip address={r.reporter} size={14} copyable={false} /></div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      toast({ kind: "info", title: "Moderation item selected", body: `Open the moderation queue to resolve case ${r.id}.` });
                    }}
                  >
                    Review
                  </Button>
                </div>
              ))
            )}
          </Panel>
        </section>

        {/* platform alerts */}
        <section className="space-y-4">
          <SectionHeading eyebrow="Signals" title="Platform alerts" className="max-w-lg" />
          <Panel className="divide-y divide-line/60">
            {alerts.map((a) => (
              <div key={a.id} className="flex items-start gap-3 p-4">
                <AlertTriangle className={
                  a.severity === "critical" ? "mt-0.5 size-4 shrink-0 text-danger" : a.severity === "warn" ? "mt-0.5 size-4 shrink-0 text-gold" : "mt-0.5 size-4 shrink-0 text-cyanx"
                } />
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-muted">{a.text}</p>
                </div>
                <Badge tone={a.severity === "critical" ? "danger" : a.severity === "warn" ? "gold" : "cyan"}>{a.severity}</Badge>
              </div>
            ))}
          </Panel>
          <Panel className="flex items-center gap-4 p-5">
            <ShieldCheck className="size-8 shrink-0 text-accent" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-ink">Audit trail</div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                Administrative actions — moderation decisions, fee and flag changes, API keys, operator grants — are
                recorded in an append-only audit log.
              </p>
            </div>
            <Button href="/admin/audit" size="sm" variant="secondary" className="ml-auto shrink-0">
              Audit log
            </Button>
          </Panel>
        </section>
      </div>
    </div>
  );
}
