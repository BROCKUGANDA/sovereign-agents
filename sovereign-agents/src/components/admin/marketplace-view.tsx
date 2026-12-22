"use client";

import { useMemo, useState } from "react";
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
import type { Agent, Listing } from "@/lib/types";

const VOLUME_SERIES = [6.2, 9.4, 7.8, 12.1, 10.6, 14.8, 13.2, 18.4, 16.1, 21.7, 19.3, 24.6, 22.9, 28.4];

export function AdminMarketplace() {
  const { toast } = useToast();
  const listings = useApi<{ listings: Listing[] }>("/api/marketplace/listings?status=active");
  const agents = useApi<{ agents: Agent[] }>("/api/agents");

  const [cancelled, setCancelled] = useState<string[]>([]);
  const [flagged, setFlagged] = useState<string[]>([]);
  const [cancelTarget, setCancelTarget] = useState<Listing | null>(null);
  const [feeOpen, setFeeOpen] = useState(false);
  const [fee, setFee] = useState(2.5);

  const nameMap = useMemo(() => new Map((agents.data?.agents ?? []).map((a) => [a.id, a.name])), [agents.data]);
  const activeListings = useMemo(
    () => (listings.data?.listings ?? []).filter((l) => !cancelled.includes(l.id)),
    [listings.data, cancelled]
  );
  const totalValue = activeListings.reduce((s, l) => s + l.priceEth, 0);
  const avgPrice = activeListings.length ? Math.round((totalValue / activeListings.length) * 100) / 100 : 0;
  const volume24h = 42.8;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Exchange supervision"
        title="Marketplace"
        description="Live listings, sale metrics and fee configuration for the Sovereign Exchange."
        actions={<Button variant="secondary" icon={<Percent className="size-4" />} onClick={() => setFeeOpen(true)}>Fee configuration</Button>}
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat label="24h volume" value={<EthPrice eth={volume24h} size="lg" />} delta="+9.4%" sub="vs prior 24h" />
        {listings.loading && !listings.data ? (
          <Skeleton className="h-[108px]" />
        ) : (
          <Stat label="Active listings" value={activeListings.length} sub="fixed + auction" />
        )}
        <Stat label="Average listing" value={<EthPrice eth={avgPrice} size="lg" />} sub="across exchange" />
        <Stat label="Fee revenue (24h)" value={<EthPrice eth={Math.round(volume24h * (fee / 100) * 100) / 100} size="lg" />} sub={`${fee}% protocol fee`} />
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
                        onClick={() => {
                          setFlagged((f) => [...f, l.id]);
                          toast({ kind: "info", title: "Listing flagged", body: `Listing ${l.id} queued for review — seller notified.` });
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
              <span className="text-sm font-medium text-cyanx">28.4 ETH</span>
            </div>
            <Sparkline data={VOLUME_SERIES} className="mt-4" height={64} color="#3fd9ff" />
            <div className="mt-2 flex justify-between font-mono text-[10px] text-faint">
              <span>D1</span>
              <span>NOW</span>
            </div>
          </Panel>

          <Panel className="p-5">
            <div className="micro">Fee configuration</div>
            <div className="mt-3 flex items-baseline justify-between">
              <div className="font-display text-2xl font-semibold text-ink">{fee.toFixed(1)}%</div>
              <Badge tone="gold">protocol fee</Badge>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Applied to every exchange sale. Split 70/30 between creator royalties enforcement and protocol treasury.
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
              onClick={() => {
                if (cancelTarget) {
                  setCancelled((c) => [...c, cancelTarget.id]);
                  toast({ kind: "info", title: "Listing cancelled", body: `Listing ${cancelTarget.id} voided by admin action — recorded in the audit log.` });
                }
                setCancelTarget(null);
              }}
            >
              Cancel listing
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
            onChange={setFee}
            min={0}
            max={5}
            step={0.1}
            format={(v) => `${v.toFixed(1)}%`}
          />
          <div className="space-y-2 rounded-xl border border-line bg-obsidian/50 p-4 text-xs leading-relaxed text-muted">
            <div className="flex justify-between"><span>Current fee</span><span className="font-mono text-ink">2.5%</span></div>
            <div className="flex justify-between"><span>Proposed fee</span><span className="font-mono text-gold">{fee.toFixed(1)}%</span></div>
            <div className="flex justify-between"><span>Projected 30d revenue</span><span className="font-mono text-ink">{(1180 * (fee / 100)).toFixed(1)} ETH</span></div>
          </div>
          <p className="text-xs leading-relaxed text-faint">
            Fee changes require a timelocked governance transaction and take effect after a 48-hour delay.
          </p>
          <div className="flex gap-3">
            <Button variant="ghost" full onClick={() => setFeeOpen(false)}>
              Discard
            </Button>
            <Button
              variant="primary"
              full
              onClick={() => {
                setFeeOpen(false);
                toast({ kind: "chain", title: "Fee update queued", body: `Protocol fee update to ${fee.toFixed(1)}% entered the 48h timelock — visible in the audit log.` });
              }}
            >
              Queue fee update
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
