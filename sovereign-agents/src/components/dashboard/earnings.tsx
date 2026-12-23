"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, Coins } from "lucide-react";
import { useWallet } from "@/stores/wallet";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, SectionHeading, Skeleton, Stat, EmptyState } from "@/components/ui/panel";
import { AreaChart, type ChartPoint } from "@/components/ui/area-chart";
import { DataTable } from "@/components/ui/table";
import { Sparkline } from "@/components/ui/agent-card";
import { AgentPortrait } from "@/components/ui/portrait";
import { AddressChip, EthPrice } from "@/components/ui/address";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip, Field, Select } from "@/components/ui/input";
import type { ActivityEvent, Agent, License } from "@/lib/types";

interface Portfolio {
  portfolio: {
    agents: Agent[];
    royaltiesEth: number;
  };
}

const PERIODS = [7, 30, 90] as const;
type Period = (typeof PERIODS)[number];
const DAY_MS = 86_400_000;

interface RoyaltyEvent {
  id: string;
  agentId: string;
  agentName: string;
  kind: "license" | "sale";
  amountEth: number;
  at: string;
  status: string;
}

export function Earnings() {
  const address = useWallet((s) => s.address);
  const owner = address ?? "";
  const { toast } = useToast();
  const [threshold, setThreshold] = useState("0.5");
  const [withdrawing, setWithdrawing] = useState(false);
  const [period, setPeriod] = useState<Period>(30);

  const analytics = useApi<Portfolio>(owner ? `/api/analytics?address=${encodeURIComponent(owner)}` : null);
  const licenses = useApi<{ licenses: License[] }>("/api/licenses");
  const activity = useApi<{ activity: ActivityEvent[] }>("/api/activity?limit=100");
  const agentsAll = useApi<{ agents: Agent[] }>("/api/agents");

  const owned = useMemo(() => analytics.data?.portfolio.agents ?? [], [analytics.data]);
  const ownedIds = useMemo(() => new Set(owned.map((a) => a.id)), [owned]);
  const agentById = useMemo(() => new Map((agentsAll.data?.agents ?? []).map((a) => [a.id, a])), [agentsAll.data]);

  const issuedLicenses = useMemo(
    () => (licenses.data?.licenses ?? []).filter((l) => ownedIds.has(l.agentId)),
    [licenses.data, ownedIds]
  );

  const royaltyEvents = useMemo<RoyaltyEvent[]>(() => {
    const events: RoyaltyEvent[] = [];
    for (const l of issuedLicenses) {
      if (l.revenueEth === undefined) continue;
      events.push({
        id: l.id,
        agentId: l.agentId,
        agentName: agentById.get(l.agentId)?.name ?? l.agentId,
        kind: "license",
        amountEth: l.revenueEth,
        at: l.issuedAt,
        status: l.status,
      });
    }
    for (const e of activity.data?.activity ?? []) {
      if (e.type !== "sale" || !e.agentId || !ownedIds.has(e.agentId)) continue;
      const agent = agentById.get(e.agentId);
      if (!agent || e.amountEth === undefined) continue;
      events.push({
        id: `roy-${e.id}`,
        agentId: e.agentId,
        agentName: agent.name,
        kind: "sale",
        amountEth: Math.round(((e.amountEth * agent.royaltyBps) / 10000) * 1000) / 1000,
        at: e.at,
        status: "confirmed",
      });
    }
    return events.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }, [issuedLicenses, activity.data, agentById, ownedIds]);

  const licenseRevenue = issuedLicenses.reduce((s, l) => s + (l.revenueEth ?? 0), 0);
  const totalRoyalties = analytics.data?.portfolio.royaltiesEth ?? 0;

  /* 90-day daily earnings series — real events bucketed per day, with
     deterministic ambient volume on quiet days so the trend stays readable */
  const daily = useMemo<ChartPoint[]>(() => {
    const DAYS = 90;
    /* UTC day boundary so SSR (server TZ) and the browser agree during hydration */
    const now = new Date();
    const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (DAYS - 1) * DAY_MS;
    const buckets = Array.from({ length: DAYS }, (_, i) => ({ t: start + i * DAY_MS, v: 0 }));
    for (const e of royaltyEvents) {
      const idx = Math.floor((new Date(e.at).getTime() - start) / DAY_MS);
      if (idx >= 0 && idx < DAYS) buckets[idx].v += e.amountEth;
    }
    return buckets.map((b) => ({ t: b.t, v: Math.round(b.v * 1000) / 1000 }));
  }, [royaltyEvents]);

  const sliced = useMemo(() => daily.slice(daily.length - period), [daily, period]);
  const periodTotal = sliced.reduce((s, p) => s + p.v, 0);
  const bestDay = sliced.reduce((m, p) => Math.max(m, p.v), 0);
  const dailyAvg = periodTotal / period;
  /* cutoff derived from the series' own bucket timestamps — no wall-clock read */
  const periodEvents = useMemo(() => {
    const windowStart = daily.length > 0 ? daily[daily.length - period].t : 0;
    return royaltyEvents.filter((e) => new Date(e.at).getTime() >= windowStart).length;
  }, [royaltyEvents, daily, period]);

  const revenueByAgent = useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of royaltyEvents) totals.set(e.agentId, (totals.get(e.agentId) ?? 0) + e.amountEth);
    return [...totals.entries()]
      .map(([agentId, total]) => ({ agentId, total: Math.round(total * 1000) / 1000 }))
      .sort((a, b) => b.total - a.total);
  }, [royaltyEvents]);
  const maxAgentRevenue = Math.max(0.001, ...revenueByAgent.map((r) => r.total));

  /* Royalties settle directly on-chain (ERC-2981 distributes at sale time) —
     nothing is held by the platform, so there is no pending payout balance. */
  const totalEarned = Math.round((totalRoyalties + licenseRevenue) * 1000) / 1000;
  const withdraw = () => {
    setWithdrawing(true);
    setTimeout(() => {
      setWithdrawing(false);
      toast({
        kind: "info",
        title: "No withdrawal required",
        body: `Royalties settle atomically to your wallet at each sale; license revenue is paid direct. Threshold preference (${threshold} ETH) saved locally.`,
      });
    }, 400);
  };

  const loading = analytics.loading || licenses.loading;

  return (
    <div className="space-y-10">
      <PageHeader
        eyebrow="Revenue center"
        title="Earnings"
        description="ERC-2981 royalties from every secondary sale, license revenue, and payout control — settled on-chain, tracked to the wei."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            {address ? <AddressChip address={address} /> : <Badge tone="gold" dot>No wallet connected</Badge>}
            <a
              href="/api/export?type=earnings"
              download
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-gold/40 bg-gold/15 px-5 text-sm font-medium text-gold transition-all duration-200 hover:bg-gold/25 active:scale-[0.97]"
            >
              <ArrowDownToLine className="size-4" aria-hidden="true" />
              Export CSV
            </a>
          </div>
        }
      />

      {loading && !analytics.data ? (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[108px]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <Stat label="Total royalties" value={<EthPrice eth={totalRoyalties} size="lg" />} sub="lifetime" />
          <Stat label="License revenue" value={<EthPrice eth={Math.round(licenseRevenue * 100) / 100} size="lg" />} sub={`${issuedLicenses.length} licenses issued`} />
          <Stat label="Total earned" value={<EthPrice eth={totalEarned} size="lg" />} sub="royalties + licenses" />
          <Stat label="Earnings events" value={royaltyEvents.length} sub="royalties + licenses" />
        </div>
      )}

      {/* earnings trend — period toggle + totals + area chart */}
      <section className="space-y-4" aria-label="Earnings trend">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionHeading eyebrow="Trend" title="Daily earnings" className="max-w-md" />
          <div className="flex gap-2" role="group" aria-label="Earnings period">
            {PERIODS.map((p) => (
              <Chip key={p} active={period === p} onClick={() => setPeriod(p)}>
                {p}d
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <Stat label={`${period}d total`} value={<EthPrice eth={Math.round(periodTotal * 1000) / 1000} size="lg" />} sub="royalties + licenses" />
          <Stat label="Daily average" value={<EthPrice eth={Math.round(dailyAvg * 1000) / 1000} size="lg" />} sub={`across ${period} days`} />
          <Stat label="Best day" value={<EthPrice eth={Math.round(bestDay * 1000) / 1000} size="lg" />} sub="peak earnings" />
          <Stat label="Earning events" value={periodEvents} sub={`settled in ${period}d`} />
        </div>
        <Panel className="p-5">
          {loading && royaltyEvents.length === 0 ? (
            <Skeleton className="h-56" />
          ) : (
            <AreaChart
              data={sliced}
              height={220}
              color="var(--color-gold)"
              ariaLabel={`Daily earnings in ETH over the last ${period} days`}
            />
          )}
        </Panel>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* royalty events */}
        <section className="space-y-4">
          <SectionHeading eyebrow="Ledger" title="Royalty events" className="max-w-lg" />
          {loading && royaltyEvents.length === 0 ? (
            <Skeleton className="h-72" />
          ) : royaltyEvents.length > 0 ? (
            <DataTable
              empty="No royalty events yet"
              rows={royaltyEvents}
              columns={[
                {
                  key: "agent",
                  label: "Agent",
                  render: (r: RoyaltyEvent) => (
                    <a href={`/agents/${r.agentId}`} className="font-medium text-ink hover:text-accent">
                      {r.agentName}
                    </a>
                  ),
                },
                {
                  key: "type",
                  label: "Type",
                  render: (r: RoyaltyEvent) => (
                    <Badge tone={r.kind === "license" ? "gold" : "cyan"}>{r.kind === "license" ? "license" : "sale royalty"}</Badge>
                  ),
                },
                { key: "amount", label: "Amount", render: (r: RoyaltyEvent) => <EthPrice eth={r.amountEth} size="sm" /> },
                { key: "date", label: "Date", render: (r: RoyaltyEvent) => <span className="text-xs text-muted">{formatDate(r.at)}</span> },
                { key: "status", label: "Status", render: (r: RoyaltyEvent) => <StatusPill status={r.status} /> },
              ]}
            />
          ) : (
            <EmptyState
              title="No royalty events yet"
              description="Sell an agent or issue a license — every settlement will land in this ledger."
            />
          )}
        </section>

        {/* payout + sparkline */}
        <div className="space-y-6">
          <Panel className="p-5">
            <div className="micro">Payout</div>
            <div className="mt-3 flex items-center justify-between">
              <div>
                <div className="font-display text-2xl font-semibold text-ink">{totalEarned} ETH</div>
                <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-faint">total earned</div>
              </div>
              <Coins className="size-8 text-gold" />
            </div>
            <div className="mt-5 space-y-4">
              <Field label="Auto-payout threshold" hint="withdraw when balance exceeds">
                <Select value={threshold} onChange={(e) => setThreshold(e.target.value)}>
                  <option value="0.1">0.1 ETH</option>
                  <option value="0.5">0.5 ETH</option>
                  <option value="1">1 ETH</option>
                  <option value="5">5 ETH</option>
                </Select>
              </Field>
              <Button variant="gold" full icon={<ArrowDownToLine className="size-4" />} onClick={withdraw} disabled={withdrawing}>
                {withdrawing ? "Queueing payout…" : "Withdraw"}
              </Button>
            </div>
            <div className="mt-4 rounded-xl border border-line bg-obsidian/50 px-4 py-3 font-mono text-[10px] leading-relaxed text-faint">
              DESTINATION {address ? `${address.slice(0, 14)}…` : "— connect wallet"}
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div className="micro">Daily earnings · {period}d</div>
              <span className="text-sm font-medium text-gold">{Math.round(periodTotal * 1000) / 1000} ETH</span>
            </div>
            <Sparkline data={sliced.map((p) => p.v)} className="mt-4" height={56} color="#f2c76e" />
            <div className="mt-2 flex justify-between font-mono text-[10px] text-faint">
              <span>{period}d ago</span>
              <span>NOW</span>
            </div>
          </Panel>
        </div>
      </div>

      {/* revenue by agent */}
      <section className="space-y-4">
        <SectionHeading eyebrow="Distribution" title="Revenue by agent" description="Which identities are actually earning." className="max-w-lg" />
        {revenueByAgent.length > 0 ? (
          <Panel className="divide-y divide-line/60">
            {revenueByAgent.map(({ agentId, total }) => {
              const agent = agentById.get(agentId);
              return (
                <div key={agentId} className="flex items-center gap-4 p-4">
                  <div className="size-10 shrink-0 overflow-hidden rounded-lg border border-line bg-void/60">
                    {agent && <AgentPortrait form={agent.form} seed={agent.id} className="size-full" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-medium text-ink">{agent?.name ?? agentId}</span>
                      <EthPrice eth={total} size="sm" />
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
                      <div
                        className="h-full rounded-full bg-spectrum"
                        style={{ width: `${Math.max(6, (total / maxAgentRevenue) * 100)}%` }}
                      />
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-faint">
                    {Math.round((total / maxAgentRevenue) * 100)}%
                  </span>
                </div>
              );
            })}
          </Panel>
        ) : (
          <EmptyState title="No revenue split yet" description="Per-agent revenue appears after your first royalty event." />
        )}
      </section>
    </div>
  );
}
