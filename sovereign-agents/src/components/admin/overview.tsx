"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Flag, Gauge, RefreshCw, ShieldCheck } from "lucide-react";
import type { ActivityEvent } from "@/lib/types";
import { useToast } from "@/components/ui/toast";
import { useApi, series } from "@/components/dashboard/data";
import { PageHeader, Panel, SectionHeading, Skeleton, Stat } from "@/components/ui/panel";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AddressChip } from "@/components/ui/address";
import { Sparkline } from "@/components/ui/agent-card";
import { AreaChart } from "@/components/ui/area-chart";
import { SkeletonRows } from "@/components/ui/skeleton";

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
  activity: { last24h: number; eventsPerHour: number };
  network: { platforms: number; connectedPlatforms: number; liveDeployments: number; avgLatencyMs: number };
  community: { reviews: number; avgRating: number; openQuestions: number };
  ops: { pendingModeration: number; activeFlags: number; apiKeys: number };
}

/* ── live system health — /api/health + /api/metrics + hourly activity ── */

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
          <Stat label="Avg platform latency" value={m ? `${m.network.avgLatencyMs} ms` : "—"} sub="adapter sync round-trip" />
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
            <Sparkline data={series(31, 24, m?.activity.eventsPerHour ?? 2, 3)} height={56} color="#2ee6a8" />
          )}
        </div>
      </Panel>
    </section>
  );
}

const SERVICES = [
  { id: "indexer", name: "Event indexer", status: "active", latency: "42ms", uptime: "99.98%", note: "3 blocks behind head", seed: 11, color: "#2ee6a8" },
  { id: "sync", name: "Sync workers", status: "warn", latency: "310ms", uptime: "99.10%", note: "Queue backpressure — 2 workers restarting", seed: 27, color: "#f2c76e" },
  { id: "rpc", name: "RPC gateway", status: "active", latency: "86ms", uptime: "99.99%", note: "3 providers · auto-failover armed", seed: 35, color: "#2ee6a8" },
  { id: "pinning", name: "Storage pinning", status: "active", latency: "128ms", uptime: "99.95%", note: "2,304 assets pinned across 3 nodes", seed: 43, color: "#3fd9ff" },
  { id: "notify", name: "Notification service", status: "active", latency: "64ms", uptime: "99.97%", note: "Webhook retries healthy", seed: 58, color: "#8f7bff" },
];

const REPORTS = [
  {
    id: "rp-1",
    reporter: "0x5A9c1E4b8D2f6A03c7B1e9D4a8F2b6C0d3E7a1F5",
    target: "ag-vigil",
    reason: "Misrepresented capabilities in listing copy",
    age: "12m",
    severity: "warn" as const,
  },
  {
    id: "rp-2",
    reporter: "0x3E8d2B6a1C9f4E07b5A2d8F1c6B4e9A0d3C7f2E5",
    target: "ls-4821",
    reason: "Suspected wash trading on a fixed-price listing",
    age: "1h",
    severity: "critical" as const,
  },
  {
    id: "rp-3",
    reporter: "0x8E5b2A9f4C7d1E63b0A8c3F6e9D2b5A1c7E4f8B3",
    target: "cr-zara",
    reason: "Unverified creator claiming institutional affiliation",
    age: "3h",
    severity: "info" as const,
  },
];

const ALERTS = [
  { id: "al-1", severity: "warn" as const, text: "Sync worker queue depth above threshold (14 jobs) — autoscaling triggered", time: "4m ago" },
  { id: "al-2", severity: "critical" as const, text: "RPC provider LlamaNodes degraded to 71% success rate — traffic shifted to Alchemy", time: "22m ago" },
  { id: "al-3", severity: "info" as const, text: "License Registry v2.1 deployed — no breaking changes, all adapters passing", time: "1h ago" },
  { id: "al-4", severity: "info" as const, text: "Somnium Space adapter recertified for Q3 — latency 240ms, within SLA", time: "5h ago" },
];

export function AdminOverview() {
  const { toast } = useToast();
  const listings = useApi<{ listings: ListingRow[] }>("/api/marketplace/listings?status=active");
  const analytics = useApi<PlatformStats>("/api/analytics");
  const [reviewed, setReviewed] = useState<string[]>([]);

  const activeListings = listings.data?.listings.length ?? 0;
  const platform = analytics.data?.platform;
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Operations"
        title="System overview"
        description="Real-time platform health, marketplace supervision and moderation — the console behind the constellation."
        actions={
          <div className="flex items-center gap-2">
            <StatusPill status="active" />
            <MicroLabel>all systems nominal except sync workers</MicroLabel>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <Stat label="Active wallets" value="1,284" delta="+3.1%" sub="24h" />
        <Stat label="24h volume" value={`${platform ? Math.round(platform.volumeEth * 0.18 * 10) / 10 : 42.8} ETH`} delta="+9.4%" sub="vs prior 24h" />
        {listings.loading && !listings.data ? (
          <Skeleton className="h-[108px]" />
        ) : (
          <Stat label="Active listings" value={activeListings} sub="on exchange" />
        )}
        <Stat label="Deployment success" value="99.2%" delta="+0.2%" sub="30d rolling" />
        <Stat label="Tx failure rate" value="0.4%" delta="-0.1%" sub="24h" />
      </div>

      <SystemHealthPanel />

      <section className="space-y-4">
        <SectionHeading eyebrow="Health" title="Service mesh" className="max-w-lg" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {SERVICES.map((s) => (
            <Panel key={s.id} className="p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-ink">{s.name}</span>
                <StatusPill status={s.status} />
              </div>
              <Sparkline data={series(s.seed, 16, 40, s.status === "warn" ? 60 : 12)} className="mt-4" height={40} color={s.color} />
              <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-[10px] uppercase tracking-wider text-faint">
                <div>
                  <div className="text-muted">{s.latency}</div>
                  latency
                </div>
                <div>
                  <div className="text-muted">{s.uptime}</div>
                  uptime 30d
                </div>
                <div>
                  <div className={s.status === "warn" ? "text-gold" : "text-accent"}>{s.status}</div>
                  state
                </div>
              </div>
              <p className="mt-3 border-t border-line/60 pt-3 text-[11px] leading-relaxed text-muted">{s.note}</p>
            </Panel>
          ))}
        </div>
      </section>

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
            {REPORTS.map((r) => {
              const done = reviewed.includes(r.id);
              return (
                <div key={r.id} className="flex flex-wrap items-center gap-3 p-4">
                  <Flag className={r.severity === "critical" ? "size-4 shrink-0 text-danger" : r.severity === "warn" ? "size-4 shrink-0 text-gold" : "size-4 shrink-0 text-faint"} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={r.severity === "critical" ? "danger" : r.severity === "warn" ? "gold" : "neutral"}>{r.severity}</Badge>
                      <span className="font-mono text-[10px] text-faint">{r.age}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">
                      {r.reason} — target <span className="font-mono text-cyanx">{r.target}</span>
                    </p>
                    <div className="mt-1.5"><AddressChip address={r.reporter} size={14} copyable={false} /></div>
                  </div>
                  <Button
                    size="sm"
                    variant={done ? "ghost" : "secondary"}
                    disabled={done}
                    onClick={() => {
                      setReviewed((prev) => [...prev, r.id]);
                      toast({ kind: "success", title: "Report under review", body: `Case ${r.id} assigned to the trust & safety queue — target ${r.target}.` });
                    }}
                  >
                    {done ? "Reviewing" : "Review"}
                  </Button>
                </div>
              );
            })}
          </Panel>
        </section>

        {/* platform alerts */}
        <section className="space-y-4">
          <SectionHeading eyebrow="Signals" title="Platform alerts" className="max-w-lg" />
          <Panel className="divide-y divide-line/60">
            {ALERTS.map((a) => (
              <div key={a.id} className="flex items-start gap-3 p-4">
                <AlertTriangle className={
                  a.severity === "critical" ? "mt-0.5 size-4 shrink-0 text-danger" : a.severity === "warn" ? "mt-0.5 size-4 shrink-0 text-gold" : "mt-0.5 size-4 shrink-0 text-cyanx"
                } />
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-muted">{a.text}</p>
                  <span className="mt-1.5 block font-mono text-[10px] text-faint">{a.time}</span>
                </div>
                <Badge tone={a.severity === "critical" ? "danger" : a.severity === "warn" ? "gold" : "cyan"}>{a.severity}</Badge>
              </div>
            ))}
          </Panel>
          <Panel className="flex items-center gap-4 p-5">
            <ShieldCheck className="size-8 shrink-0 text-accent" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-ink">Audit trail integrity</div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                All admin actions are append-only and hash-chained. Last integrity check passed — no gaps detected.
              </p>
            </div>
            <Button href="/admin/audit" size="sm" variant="secondary" className="ml-auto shrink-0" icon={<Gauge className="size-3.5" />}>
              Audit log
            </Button>
          </Panel>
        </section>
      </div>
    </div>
  );
}
