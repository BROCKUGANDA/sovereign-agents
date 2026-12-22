import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowUpRight } from "lucide-react";
import { getActivity, getAgent, getCreator, getListing, getPriceHistory } from "@/lib/db";
import { capById } from "@/lib/catalog";
import { AgentAvatar3D } from "@/components/three/agent-avatar-3d";
import { ActivityRow, CapabilityRadar, Timeline } from "@/components/ui/agent-card";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChainBadge } from "@/components/ui/chain";
import { Identicon } from "@/components/ui/address";
import { Panel, Skeleton } from "@/components/ui/panel";
import { TradePanel } from "@/components/marketplace/trade-panel";
import { WatchButton } from "@/components/marketplace/watch-button";
import { OffersPanel } from "@/components/marketplace/offers-panel";
import { PriceHistoryCard } from "@/components/marketplace/price-history-card";
import { TradeHistory } from "@/components/marketplace/trade-history";

export async function generateMetadata({ params }: { params: Promise<{ listingId: string }> }) {
  const { listingId } = await params;
  const listing = getListing(listingId);
  const agent = listing ? getAgent(listing.agentId) : undefined;
  return {
    title: agent ? `${agent.name} — Sovereign Exchange` : "Listing — Sovereign Exchange",
    description: agent
      ? `${agent.name} · ${agent.tagline} — ${listing?.type === "auction" ? "on-chain auction" : "fixed-price sale"} on the Sovereign Exchange.`
      : "Trade sovereign agent NFTs on the Sovereign Exchange.",
  };
}

export default function ListingPage({ params }: { params: Promise<{ listingId: string }> }) {
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <Suspense fallback={<ListingFallback />}>
        <ListingContent params={params} />
      </Suspense>
    </div>
  );
}

function ListingFallback() {
  return (
    <div aria-busy="true" aria-label="Loading listing" className="grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="space-y-6">
        <Skeleton className="h-[520px]" />
        <Skeleton className="h-64" />
      </div>
      <div className="space-y-6">
        <Skeleton className="h-48" />
        <Skeleton className="h-80" />
        <Skeleton className="h-56" />
      </div>
    </div>
  );
}

async function ListingContent({ params }: { params: Promise<{ listingId: string }> }) {
  const { listingId } = await params;
  await connection();
  const listing = getListing(listingId);
  if (!listing) notFound();
  const agent = getAgent(listing.agentId);
  if (!agent) notFound();
  const creator = getCreator(agent.creatorId);
  const activity = getActivity(8, agent.id);
  const tradeActivity = getActivity(50, agent.id);
  const priceHistory = getPriceHistory(listing.id);
  const stats = agent.stats;

  return (
    <>
      {/* breadcrumb */}
      <nav className="mb-8 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-faint" aria-label="Breadcrumb">
        <Link href="/marketplace" className="transition-colors hover:text-accent">Exchange</Link>
        <span>/</span>
        <span className="text-muted">{listing.id}</span>
        <span>/</span>
        <span className="text-ink">{agent.name}</span>
      </nav>

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* ── LEFT: specimen + capability + provenance ── */}
        <div className="space-y-6">
          <Panel className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <MicroLabel bright>Specimen viewer</MicroLabel>
              <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-faint">
                drag to orbit · scroll to zoom
              </span>
            </div>
            <div className="relative h-[420px] md:h-[500px]">
              <AgentAvatar3D form={agent.form} interactive showFloor className="size-full" />
            </div>
          </Panel>

          <Panel className="p-6">
            <div className="micro mb-4 text-accent">Capability profile</div>
            {agent.capabilities.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {agent.capabilities.map((c) => (
                  <Badge key={c} tone="outline">{capById(c)?.label ?? c}</Badge>
                ))}
              </div>
            ) : (
              <p className="text-xs text-faint">No capabilities bound — identity-only specimen.</p>
            )}
            <div className="mt-6 grid items-center gap-6 sm:grid-cols-[190px_minmax(0,1fr)]">
              <CapabilityRadar stats={stats} />
              <ul className="space-y-3">
                {Object.entries(stats).map(([k, v]) => (
                  <li key={k}>
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em]">
                      <span className="text-muted">{k}</span>
                      <span className="text-ink tabular-nums">{v}</span>
                    </div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-raised">
                      <div
                        className="h-full rounded-full bg-spectrum"
                        style={{ width: `${v}%` }}
                        role="progressbar"
                        aria-valuenow={v}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={k}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>

          <PriceHistoryCard points={priceHistory} agentName={agent.name} />

          <Panel className="p-6">
            <div className="micro mb-5 text-accent">Provenance</div>
            <Timeline events={[...agent.provenance].reverse()} />
          </Panel>
        </div>

        {/* ── RIGHT: identity + trade + activity ── */}
        <div className="space-y-6">
          <Panel className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill status={agent.rarity} />
                  {agent.tokenId && (
                    <span className="rounded-md border border-line bg-raised/50 px-1.5 py-0.5 font-mono text-[10px] text-faint">
                      ERC-721 #{agent.tokenId}
                    </span>
                  )}
                  <ChainBadge chainId={agent.chainId} />
                  <StatusPill status={listing.status} />
                </div>
                <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-ink md:text-[40px] md:leading-[1.08]">
                  {agent.name}
                </h1>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{agent.tagline}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <WatchButton listingId={listing.id} agentName={agent.name} labeled />
                <Button variant="ghost" size="sm" href={`/agents/${agent.id}`} trailing={<ArrowUpRight className="size-3.5" />}>
                  View agent page
                </Button>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-line pt-5">
              <Identicon seed={creator?.address ?? agent.creatorId} size={30} />
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-ink">
                  {creator?.name ?? "Unknown creator"}
                  {creator?.verified && <Badge tone="cyan">verified</Badge>}
                </div>
                <div className="mt-0.5 text-xs text-faint">
                  Creator · @{creator?.handle ?? "unknown"} · v{agent.version}
                </div>
              </div>
              <div className="ml-auto text-right">
                <div className="micro">Royalty</div>
                <div className="mt-0.5 font-mono text-sm text-ink">{agent.royaltyBps / 100}% · ERC-2981</div>
              </div>
              <div className="text-right">
                <div className="micro">Seller</div>
                <div className="mt-0.5">
                  <Identicon seed={listing.seller} size={20} />
                  <span className="ml-2 font-mono text-xs text-muted">{listing.seller.slice(0, 10)}…</span>
                </div>
              </div>
            </div>
          </Panel>

          <TradePanel listing={listing} agentName={agent.name} royaltyBps={agent.royaltyBps} />

          <OffersPanel
            listingId={listing.id}
            agentName={agent.name}
            active={listing.status === "active"}
            initialOffers={listing.offers}
          />

          <TradeHistory offers={listing.offers} activity={tradeActivity} agentName={agent.name} />

          <Panel className="p-6">
            <div className="flex items-center justify-between">
              <div className="micro micro-bright">Agent activity</div>
              <Link href="/scan" className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint transition-colors hover:text-accent">
                Full ledger
              </Link>
            </div>
            <div className="mt-4 space-y-1">
              {activity.length === 0 ? (
                <p className="py-6 text-center text-xs text-faint">No recorded events for this agent yet.</p>
              ) : (
                activity.map((e) => <ActivityRow key={e.id} event={e} agentName={agent.name} />)
              )}
            </div>
          </Panel>

          <p className="text-center font-mono text-[9px] uppercase leading-relaxed tracking-[0.2em] text-faint">
            Settlement is atomic · royalties enforced via ERC-2981 during settlement
          </p>
        </div>
      </div>
    </>
  );
}
