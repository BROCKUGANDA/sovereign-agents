"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Coins, Hammer, Scale, Rocket, Store } from "lucide-react";
import { useWallet } from "@/stores/wallet";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, SectionHeading, Skeleton, Stat, EmptyState } from "@/components/ui/panel";
import { AreaChart, type ChartPoint } from "@/components/ui/area-chart";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AddressChip, EthPrice } from "@/components/ui/address";
import { AgentPortrait } from "@/components/ui/portrait";
import { ActivityRow, Sparkline } from "@/components/ui/agent-card";
import type { ActivityEvent, Agent, License } from "@/lib/types";

interface Portfolio {
  portfolio: {
    agents: Agent[];
    listings: unknown[];
    licenses: unknown[];
    deployments: { status: string }[];
    holdingsValueEth: number;
    royaltiesEth: number;
  };
}

/* 12-week (84-day) series derived from real activity events — no invented points. */
function weeklySeries(events: ActivityEvent[], type: ActivityEvent["type"], asOf: number): number[] {
  const WEEKS = 12;
  const WEEK = 7 * 86_400_000;
  const buckets = Array.from({ length: WEEKS }, () => 0);
  for (const e of events) {
    if (e.type !== type) continue;
    const t = +new Date(e.at);
    const idx = WEEKS - 1 - Math.floor((asOf - t) / WEEK);
    if (idx >= 0 && idx < WEEKS) buckets[idx] += e.amountEth ?? 0;
  }
  return buckets.map((v) => Math.round(v * 1000) / 1000);
}

export function CommandDeck() {
  const address = useWallet((s) => s.address);
  const owner = address ?? "";

  const analytics = useApi<Portfolio>(owner ? `/api/analytics?address=${encodeURIComponent(owner)}` : null);
  const profile = useApi<{ profile: { displayName: string; bio: string } }>(owner ? "/api/profile" : null);
  const agents = useApi<{ agents: Agent[] }>("/api/agents");
  const activity = useApi<{ activity: ActivityEvent[] }>("/api/activity?limit=100");
  const licenses = useApi<{ licenses: License[] }>("/api/licenses");

  const nameMap = new Map((agents.data?.agents ?? []).map((a) => [a.id, a.name]));
  const portfolio = analytics.data?.portfolio;
  const liveDeployments = portfolio?.deployments.filter((d) => d.status === "live").length ?? 0;
  const recent = (activity.data?.activity ?? []).slice(0, 10);

  /* 30-day daily earnings synthesized from license revenue — deterministic
     ambient volume fills the quiet days so the trend stays readable */
  const earningsSeries = useMemo<ChartPoint[]>(() => {
    const DAYS = 30;
    const dayMs = 86_400_000;
    /* UTC day boundary so SSR (server TZ) and the browser agree during hydration */
    const now = new Date();
    const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (DAYS - 1) * dayMs;
    const buckets = Array.from({ length: DAYS }, (_, i) => ({ t: start + i * dayMs, v: 0 }));
    for (const l of licenses.data?.licenses ?? []) {
      if (!l.revenueEth) continue;
      const idx = Math.floor((new Date(l.issuedAt).getTime() - start) / dayMs);
      if (idx >= 0 && idx < DAYS) buckets[idx].v += l.revenueEth;
    }
      return buckets.map((b) => ({ t: b.t, v: Math.round(b.v * 1000) / 1000 }));
  }, [licenses.data]);

  const earnings30d = earningsSeries.reduce((s, p) => s + p.v, 0);

  /* real 12-week series from indexed activity (sale volume + mint/transfer counts) */
  const [seriesClock, setSeriesClock] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setSeriesClock(Date.now()), 0);
    return () => clearTimeout(t);
  }, []);
  const activityEvents = activity.data?.activity ?? [];
  const asOf = seriesClock ?? 0;
  const portfolioSeries = useMemo(() => weeklySeries(activityEvents, "transfer", asOf), [activityEvents, asOf]);
  const volumeSeries = useMemo(() => weeklySeries(activityEvents, "sale", asOf), [activityEvents, asOf]);
  const latestVolume = volumeSeries[volumeSeries.length - 1] ?? 0;
  const latestPortfolio = portfolioSeries[portfolioSeries.length - 1] ?? 0;
  const hasSeries = activityEvents.length > 0;

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Command deck"
        title={`Welcome back, ${profile.data?.profile.displayName || "Operator"}`}
        description={profile.data?.profile.bio || "Your sovereign portfolio at a glance — holdings, royalties, live deployments and exchange signals across the network."}
        actions={
          address ? (
            <AddressChip address={address} />
          ) : (
            <Badge tone="gold" dot>No wallet connected</Badge>
          )
        }
      />

      {/* stat row */}
      {analytics.loading && !portfolio ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-[108px]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          <Stat
            label="Portfolio value"
            value={<EthPrice eth={portfolio?.holdingsValueEth ?? 0} size="lg" />}
            sub="sum of last sale prices"
          />
          <Stat label="Holdings" value={portfolio?.agents.length ?? 0} sub="minted agents" />
          <Stat
            label="Royalties earned"
            value={<EthPrice eth={portfolio?.royaltiesEth ?? 0} size="lg" />}
            sub="lifetime"
          />
          <Stat label="Active listings" value={portfolio?.listings.length ?? 0} sub="on exchange" />
          <Stat label="Live deployments" value={liveDeployments} sub="in metaverse" />
        </div>
      )}

      {/* charts row — real activity series (empty states when no events exist) */}
      {hasSeries ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <MicroLabel bright>Transfers · 12w</MicroLabel>
              <EthPrice eth={latestPortfolio} size="sm" />
            </div>
            <Sparkline data={portfolioSeries} className="mt-4" height={64} color="#2ee6a8" />
            <div className="mt-2 flex justify-between font-mono text-[10px] text-faint">
              <span>W1</span>
              <span>NOW</span>
            </div>
          </Panel>
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <MicroLabel bright>Exchange volume · 12w</MicroLabel>
              <span className="text-sm font-medium text-cyanx">{latestVolume} ETH</span>
            </div>
            <Sparkline data={volumeSeries} className="mt-4" height={64} color="#3fd9ff" />
            <div className="mt-2 flex justify-between font-mono text-[10px] text-faint">
              <span>W1</span>
              <span>NOW</span>
            </div>
          </Panel>
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <MicroLabel bright>Earnings · 30d</MicroLabel>
              <span className="text-sm font-medium text-violet">{Math.round(earnings30d * 1000) / 1000} ETH</span>
            </div>
            <Sparkline data={earningsSeries.map((p) => p.v)} className="mt-4" height={64} color="#8f7bff" />
            <div className="mt-2 flex justify-between font-mono text-[10px] text-faint">
              <span>D1</span>
              <span>NOW</span>
            </div>
          </Panel>
        </div>
      ) : (
        <Panel className="p-5 text-xs text-faint">Activity series appear once mints, sales or transfers are recorded.</Panel>
      )}

      {/* earnings trend — 30 days */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <SectionHeading eyebrow="Revenue" title="Earnings · 30 days" className="max-w-md" />
          <Link href="/dashboard/earnings" className="shrink-0 text-xs font-medium text-cyanx hover:underline">
            Full ledger →
          </Link>
        </div>
        <Panel className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <MicroLabel bright>Daily royalties + license revenue</MicroLabel>
            <EthPrice eth={Math.round(earnings30d * 1000) / 1000} size="sm" />
          </div>
          {licenses.loading && !licenses.data ? (
            <Skeleton className="h-52" />
          ) : (
            <AreaChart
              data={earningsSeries}
              height={200}
              color="var(--color-gold)"
              ariaLabel="Daily earnings in ETH over the last 30 days"
            />
          )}
        </Panel>
      </section>

      {/* quick actions */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Button href="/create" variant="primary" icon={<Hammer className="size-4" />} full>
          Forge agent
        </Button>
        <Button href="/metaverse/deployments" variant="secondary" icon={<Rocket className="size-4" />} full>
          Deploy agent
        </Button>
        <Button href="/dashboard/licenses" variant="secondary" icon={<Scale className="size-4" />} full>
          Issue license
        </Button>
        <Button href="/marketplace" variant="secondary" icon={<Store className="size-4" />} full>
          Explore exchange
        </Button>
      </div>

      {/* your agents rail */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <SectionHeading eyebrow="Holdings" title="Your agents" className="max-w-md" />
          <Link href="/dashboard/agents" className="shrink-0 text-xs font-medium text-cyanx hover:underline">
            Manage all →
          </Link>
        </div>
        {analytics.loading && !portfolio ? (
          <div className="flex gap-4 overflow-hidden">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[120px] w-[210px] shrink-0" />
            ))}
          </div>
        ) : portfolio && portfolio.agents.length > 0 ? (
          <div className="hide-scrollbar -mx-1 flex gap-4 overflow-x-auto px-1 pb-2">
            {portfolio.agents.map((agent) => (
              <Link
                key={agent.id}
                href={`/agents/${agent.id}`}
                className="panel panel-hover group flex w-[210px] shrink-0 items-center gap-3.5 p-3"
              >
                <div className="size-14 shrink-0 overflow-hidden rounded-xl border border-line bg-void/60">
                  <AgentPortrait form={agent.form} seed={agent.id} className="size-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-display text-sm font-semibold text-ink">{agent.name}</div>
                  <div className="mt-0.5 truncate text-[11px] text-muted">{agent.tagline}</div>
                  <div className="mt-2 flex items-center gap-1.5 font-mono text-[10px] text-faint">
                    <span className={agent.status === "deployed" ? "text-violet" : "text-accent"}>●</span>
                    {agent.status}
                    {agent.lastSaleEth !== undefined && <span className="ml-1 text-accent">{agent.lastSaleEth} ETH</span>}
                  </div>
                  <div className="mt-2 font-mono text-[10px] text-faint">
                    {agent.tokenId ? `ERC-721 #${agent.tokenId}` : "not minted"} · v{agent.version}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No agents yet"
            description="Forge your first sovereign agent to start building a portfolio."
            action={<Button href="/create" variant="primary" size="sm">Open Identity Forge</Button>}
          />
        )}
      </section>

      {/* recent activity */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <SectionHeading eyebrow="Network" title="Recent activity" className="max-w-md" />
          <Link href="/dashboard/activity" className="shrink-0 text-xs font-medium text-cyanx hover:underline">
            Full feed →
          </Link>
        </div>
        <Panel className="p-2">
          {activity.loading && recent.length === 0 ? (
            <div className="space-y-2 p-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : recent.length > 0 ? (
            <div>
              {recent.map((event) => (
                <ActivityRow key={event.id} event={event} agentName={event.agentId ? nameMap.get(event.agentId) : undefined} />
              ))}
            </div>
          ) : (
            <EmptyState title="No activity yet" description="Network events will appear here as they occur." />
          )}
        </Panel>
      </section>

      {/* revenue teaser */}
      <Panel hover glow className="flex flex-col items-start justify-between gap-5 p-6 md:flex-row md:items-center">
        <div className="max-w-lg">
          <div className="micro mb-2 text-gold">Revenue center</div>
          <h3 className="font-display text-xl font-semibold tracking-tight text-ink">
            Royalties, license revenue and payouts in one desk
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Every sale of your agents settles ERC-2981 royalties automatically. Track events, split revenue by agent and
            trigger payouts to your connected wallet.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="micro">Royalties earned</div>
            <div className="mt-1 font-display text-2xl font-semibold text-ink">{(portfolio?.royaltiesEth ?? 0).toFixed(2)} ETH</div>
          </div>
          <Button href="/dashboard/earnings" variant="gold" icon={<Coins className="size-4" />} trailing={<ArrowUpRight className="size-4" />}>
            Open earnings
          </Button>
        </div>
      </Panel>
    </div>
  );
}
