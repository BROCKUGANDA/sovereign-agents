"use client";

import { useEffect, useMemo, useState } from "react";
import { Ban, Flag, Percent } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { formatDate } from "@/lib/format";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, SectionHeading, Skeleton, Stat } from "@/components/ui/panel";
import { DataTable } from "@/components/ui/table";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Slider } from "@/components/ui/input";
import { AddressChip, EthPrice } from "@/components/ui/address";
import { Sparkline } from "@/components/ui/agent-card";
import type { ActivityEvent, Agent, Listing } from "@/lib/types";

interface PlatformConfig {
  platformFeeBps: number;
}

export function AdminMarketplace() {
  const { toast } = useToast();
  const listings = useApi<{ listings: Listing[] }>("/api/marketplace/listings?status=active");
  const agents = useApi<{ agents: Agent[] }>("/api/agents");
  const activity = useApi<{ activity: ActivityEvent[] }>("/api/activity?limit=400");
  const config = useApi<PlatformConfig>("/api/platform/config");

  const [cancelled, setCancelled] = useState<string[]>([]);
  const [flagged, setFlagged] = useState<string[]>([]);
  const [cancelTarget, setCancelTarget] = useState<Listing | null>(null);
  const [feeOpen, setFeeOpen] = useState(false);
  const [feeOverride, setFeeOverride] = useState<number | null>(null);
  const currentFee = config.data ? config.data.platformFeeBps / 100 : 2.5;
  const fee = feeOverride ?? currentFee;
  const [cancelling, setCancelling] = useState(false);

  const nameMap = useMemo(() => new Map((agents.data?.agents ?? []).map((a) => [a.id, a.name])), [agents.data]);
  const activeListings = useMemo(
    () => (listings.data?.listings ?? []).filter((l) => !cancelled.includes(l.id)),
    [listings.data, cancelled]
  );
  const totalValue = activeListings.reduce((s, l) => s + l.priceEth, 0);
  const avgPrice = activeListings.length ? Math.round((totalValue / activeListings.length) * 100) / 100 : 0;

  /* clock captured after mount — keeps Date.now()/new Date() out of the render path */
  const [clock, setClock] = useState<{ now: number; dayStart: number } | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      const now = Date.now();
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      setClock({ now, dayStart: d.getTime() });
    }, 0);
    return () => clearTimeout(t);
  }, []);

  /* real sales only: index sale events, derive 24h volume and a 14-day series. */
  const { volume24h, volumeSeries } = useMemo(() => {
    if (!clock) return { volume24h: 0, volumeSeries: Array.from({ length: 14 }, () => 0) };
    const sales = (activity.data?.activity ?? []).filter((e) => e.type === "sale" && typeof e.amountEth === "number");
    const last24 = sales.filter((e) => clock.now - new Date(e.at).getTime() <= 86_400_000);
    const v24 = last24.reduce((s, e) => s + (e.amountEth ?? 0), 0);
    const DAY = 86_400_000;
    const start = clock.dayStart - 13 * DAY;
    const buckets = Array.from({ length: 14 }, () => 0);
    for (const e of sales) {
      const idx = Math.floor((new Date(e.at).getTime() - start) / DAY);
      if (idx >= 0 && idx < 14) buckets[idx] += e.amountEth ?? 0;
    }
    return { volume24h: Math.round(v24 * 100) / 100, volumeSeries: buckets.map((b) => Math.round(b * 100) / 100) };
  }, [activity.data, clock]);

  const adminCancel = async (listing: Listing) => {
    setCancelling(true);
    try {
      const res = await fetch(`/api/marketplace/listings/${encodeURIComponent(listing.id)}`, { method: "DELETE" });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(p.detail ?? p.title ?? "Cancel failed");
      }
      setCancelled((c) => [...c, listing.id]);
      listings.refetch();
      toast({ kind: "info", title: "Listing cancelled", body: `Listing ${listing.id} voided — recorded in the audit log.` });
    } catch (e) {
      toast({ kind: "error", title: "Could not cancel listing", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setCancelling(false);
    }
  };

  const saveFee = async () => {
    try {
      const res = await fetch("/api/platform/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platformFeeBps: Math.round(fee * 100) }),
      });
      if (!res.ok) {
        const p = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(p.detail ?? p.title ?? "Fee update failed");
      }
      setFeeOverride(null);
      config.refetch();
      setFeeOpen(false);
      toast({ kind: "chain", title: "Fee updated", body: `Protocol fee set to ${fee.toFixed(1)}% — recorded in the audit log.` });
    } catch (e) {
      toast({ kind: "error", title: "Could not update fee", body: e instanceof Error ? e.message : "Try again." });
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Exchange supervision"
        title="Marketplace"
        description="Live listings, sale metrics and fee configuration for the Sovereign Exchange."
        actions={<Button variant="secondary" icon={<Percent className="size-4" />} onClick={() => setFeeOpen(true)}>Fee configuration</Button>}
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="24h volume" value={<EthPrice eth={volume24h} size="lg" />} sub="from indexed sales" />
        {listings.loading && !listings.data ? (
          <Skeleton className="h-[108px]" />
        ) : (
          <Stat label="Active listings" value={activeListings.length} sub="fixed + auction" />
        )}
        <Stat label="Average listing" value={<EthPrice eth={avgPrice} size="lg" />} sub="across exchange" />
        <Stat
          label="Fee revenue (24h)"
          value={<EthPrice eth={Math.round(volume24h * (currentFee / 100) * 100) / 100} size="lg" />}
          sub={`${currentFee}% protocol fee`}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <section className="space-y-4">
          <SectionHeading eyebrow="Supervision" title="Active listings" className="max-w-lg" />
          {listings.loading && !listings.data ? (
            <Skeleton className="h-96" />
          ) : (
            <DataTable
              empty="No active listings"
              rows={activeListings}
              columns={[
                {
                  key: "agent",
                  label: "Agent",
                  render: (l: Listing) => (
                    <a href={`/agents/${l.agentId}`} className="font-medium text-ink hover:text-accent">
                      {nameMap.get(l.agentId) ?? l.agentId}
                    </a>
                  ),
                },
                { key: "seller", label: "Seller", render: (l: Listing) => <AddressChip address={l.seller} size={16} /> },
                {
                  key: "type",
                  label: "Type",
                  render: (l: Listing) => <Badge tone={l.type === "auction" ? "violet" : "cyan"}>{l.type}</Badge>,
                },
                { key: "price", label: "Price", render: (l: Listing) => <EthPrice eth={l.priceEth} size="sm" /> },
                { key: "status", label: "Status", render: (l: Listing) => <StatusPill status={flagged.includes(l.id) ? "warn" : l.status} /> },
                { key: "created", label: "Created", render: (l: Listing) => <span className="text-xs text-muted">{formatDate(l.createdAt)}</span> },
                {
                  key: "actions",
                  label: "Actions",
                  className: "text-right",
                  render: (l: Listing) => (
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Flag className="size-3.5" />}
                        disabled={flagged.includes(l.id)}
                        onClick={async () => {
                          setFlagged((f) => [...f, l.id]);
                          try {
                            const res = await fetch("/api/moderation", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({
                                kind: "listing",
                                refId: l.id,
                                refLabel: `${nameMap.get(l.agentId) ?? l.agentId} · ${l.priceEth} ETH`,
                                reason: "Flagged by administrator",
                                detail: `Listing ${l.id} flagged from the admin marketplace console for review.`,
                              }),
                            });
                            if (!res.ok) throw new Error(`Request failed (${res.status})`);
                            toast({ kind: "info", title: "Listing flagged", body: `Listing ${l.id} queued for review in moderation — seller notified.` });
                          } catch (e) {
                            setFlagged((f) => f.filter((x) => x !== l.id));
                            toast({ kind: "error", title: "Flag failed", body: e instanceof Error ? e.message : "Try again." });
                          }
                        }}
                      >
                        Flag
                      </Button>
                      <Button size="sm" variant="danger" icon={<Ban className="size-3.5" />} onClick={() => setCancelTarget(l)}>
                        Cancel
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </section>

        <div className="space-y-6">
          <Panel className="p-5">
            <div className="flex items-center justify-between">
              <div className="micro">Volume · 14d</div>
              <span className="text-sm font-medium text-cyanx">
                {volumeSeries.reduce((s, v) => s + v, 0).toFixed(2)} ETH
              </span>
            </div>
            {volumeSeries.some((v) => v > 0) ? (
              <Sparkline data={volumeSeries} className="mt-4" height={64} color="#3fd9ff" />
            ) : (
              <p className="mt-6 text-xs text-faint">No sales in the last 14 days.</p>
            )}
            <div className="mt-2 flex justify-between font-mono text-[10px] text-faint">
              <span>D1</span>
              <span>NOW</span>
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="micro">Fee configuration</div>
            <div className="mt-3 flex items-baseline justify-between">
              <div className="font-display text-2xl font-semibold text-ink">{currentFee.toFixed(1)}%</div>
              <Badge tone="gold">protocol fee</Badge>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Applied to every exchange sale. Creator royalties are paid via ERC-2981 on top of this fee.
            </p>
            <Button variant="secondary" full className="mt-4" onClick={() => setFeeOpen(true)}>
              Edit fee
            </Button>
          </Panel>
        </div>
      </div>

      {/* cancel confirm */}
      <Modal open={!!cancelTarget} onClose={() => setCancelTarget(null)} eyebrow="Exchange supervision" title="Cancel listing?">
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-muted">
            Cancelling pulls {cancelTarget ? nameMap.get(cancelTarget.agentId) ?? "the agent" : "the listing"} from the
            exchange immediately. The seller keeps custody — only the listing is voided.
          </p>
          <div className="space-y-2 rounded-xl border border-line bg-obsidian/50 p-4 font-mono text-[10px] leading-relaxed text-faint">
            <div>LISTING {cancelTarget?.id}</div>
            <div>PRICE {cancelTarget?.priceEth} ETH · {cancelTarget?.type}</div>
          </div>
          <div className="flex gap-3">
            <Button variant="ghost" full onClick={() => setCancelTarget(null)}>
              Keep listing
            </Button>
            <Button
              variant="danger"
              full
              disabled={cancelling}
              onClick={() => {
                if (cancelTarget) void adminCancel(cancelTarget);
                setCancelTarget(null);
              }}
            >
              {cancelling ? "Cancelling…" : "Cancel listing"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* fee edit */}
      <Modal open={feeOpen} onClose={() => setFeeOpen(false)} eyebrow="Protocol economics" title="Fee configuration">
        <div className="space-y-6">
          <Slider
            label="Protocol fee"
            value={fee}
            onChange={setFeeOverride}
            min={0}
            max={5}
            step={0.1}
            format={(v) => `${v.toFixed(1)}%`}
          />
          <div className="space-y-2 rounded-xl border border-line bg-obsidian/50 p-4 text-xs leading-relaxed text-muted">
            <div className="flex justify-between"><span>Current fee</span><span className="font-mono text-ink">{currentFee.toFixed(1)}%</span></div>
            <div className="flex justify-between"><span>Proposed fee</span><span className="font-mono text-gold">{fee.toFixed(1)}%</span></div>
          </div>
          <p className="text-xs leading-relaxed text-faint">
            The fee is stored in the platform configuration and applied to the next sale. Every change is written to the
            audit log.
          </p>
          <div className="flex gap-3">
            <Button variant="ghost" full onClick={() => setFeeOpen(false)}>
              Discard
            </Button>
            <Button variant="primary" full onClick={() => void saveFee()}>
              Save fee configuration
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
