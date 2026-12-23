import { Suspense } from "react";
import { connection } from "next/server";
import { db, getActivity, getAgent, getCreator, getListings } from "@/lib/db";
import { resolveGenesis } from "@/lib/genesis-protocol";
import { agentArenaStats } from "@/lib/arena";
import { verifiedCapabilityIds } from "@/lib/arena/verified";
import { PageHeader, Stat } from "@/components/ui/panel";
import { ConstellationLoader, ShimmerBar } from "@/components/ui/loading-states";
import { Button } from "@/components/ui/button";
import { MarketplaceBrowser, type ListingView } from "@/components/marketplace/marketplace-browser";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Sovereign Exchange — Agent NFT Marketplace",
  description:
    "A permissionless secondary market for sovereign agent NFTs. Fixed-price sales and on-chain auctions with ERC-2981 royalties settled atomically at close.",
};

export default function MarketplacePage() {
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <Suspense fallback={<MarketplaceFallback />}>
        <MarketplaceContent />
      </Suspense>
    </div>
  );
}

function MarketplaceFallback() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="w-full max-w-xl space-y-3">
          <ShimmerBar className="h-2.5 w-48" />
          <ShimmerBar className="h-11 w-4/5" />
          <ShimmerBar className="h-4 w-full" tone="plain" />
        </div>
        <ConstellationLoader compact label="Streaming exchange state" detail="Listings · auctions · activity" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-3 rounded-2xl border border-line bg-obsidian/60 p-5">
            <ShimmerBar className="h-2.5 w-24" tone="plain" />
            <ShimmerBar className="h-7 w-20" tone={i % 2 ? "gold" : "accent"} />
            <ShimmerBar className="h-2.5 w-28" tone="plain" />
          </div>
        ))}
      </div>
      <ShimmerBar className="h-48 w-full rounded-2xl" tone="plain" />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="overflow-hidden rounded-2xl border border-line bg-obsidian/60">
            <ShimmerBar className="aspect-[5/4] w-full rounded-none border-0" tone={i % 2 ? "gold" : "accent"} />
            <div className="space-y-2.5 p-4">
              <ShimmerBar className="h-4 w-2/3" />
              <ShimmerBar className="h-3 w-1/2" tone="plain" />
            </div>
          </div>
        ))}
      </div>
      <span className="sr-only">Loading the Sovereign Exchange</span>
    </div>
  );
}

async function MarketplaceContent() {
  await connection();

  const active = getListings().filter((l) => l.status === "active");
  const listings: ListingView[] = [];
  for (const l of active) {
    const agent = getAgent(l.agentId);
    if (!agent) continue;
    const genesis = resolveGenesis(agent);
    const stats = agentArenaStats(agent.id);
    const verifiedCaps = verifiedCapabilityIds(agent.id);
    const hasVerified = (db.arenaMatches ?? []).some((m) => (m.agentAId === agent.id || m.agentBId === agent.id) && m.verified === true && m.engine === "runtime");
    const hasExhibition = (db.arenaMatches ?? []).some((m) => (m.agentAId === agent.id || m.agentBId === agent.id) && !(m.verified === true && m.engine === "runtime"));
    listings.push({
      id: l.id,
      agentId: l.agentId,
      type: l.type,
      priceEth: l.priceEth,
      topOfferEth: l.topOfferEth,
      endsAt: l.endsAt,
      offerCount: l.offers.filter((o) => o.status === "active").length,
      status: l.status,
      createdAt: l.createdAt,
      agent: { ...agent, genesisTier: genesis.tier.id, genesisSource: genesis.source ?? undefined, genesisOrigin: genesis.originLabel },
      creatorName: getCreator(agent.creatorId)?.name ?? "unknown creator",
      genesisTier: genesis.tier.id,
      originLabel: genesis.originLabel,
      editionLabel: genesis.record ? `#${genesis.record.editionNumber}${genesis.record.supplyCap ? ` / ${genesis.record.supplyCap}` : ""}` : "legacy",
      verifiedRank: stats.rank,
      verifiedCapabilities: verifiedCaps,
      exhibitionOnly: !hasVerified && hasExhibition,
    });
  }

  const activity = getActivity(10);
  const agentNames: Record<string, string> = {};
  for (const a of db.agents) agentNames[a.id] = a.name;

  const auctions = active.filter((l) => l.type === "auction");
  const floor = active.length ? Math.min(...active.map((l) => l.priceEth)) : 0;
  const sales24 = db.activity.filter((a) => a.type === "sale" && Date.now() - +new Date(a.at) < 86_400_000);
  const vol24 = Math.round(sales24.reduce((s, a) => s + (a.amountEth ?? 0), 0) * 100) / 100;

  return (
    <>
      <PageHeader
        eyebrow="Sovereign exchange · live market"
        title={
          <>
            The Sovereign <span className="text-spectrum">Exchange</span>
          </>
        }
        description="Trade sovereign agent NFTs in fixed-price sales and on-chain auctions. Every settlement is atomic — ownership, creator royalties and platform fees clear in a single transaction."
        actions={
          <>
            <Button variant="secondary" href="/marketplace/bundles">
              Agent bundles
            </Button>
            <Button variant="secondary" href="/marketplace/equipment">
              Equipment market
            </Button>
            <Button variant="secondary" href="/explore">
              Browse all agents
            </Button>
            <Button variant="primary" href="/metaverse/deployments">
              Deploy an agent
            </Button>
          </>
        }
      />

      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="24h volume" value={`${vol24} ETH`} sub={`${sales24.length} sale${sales24.length === 1 ? "" : "s"} in 24h`} />
        <Stat
          label="Active listings"
          value={listings.length}
          sub={`${listings.filter((l) => l.type === "fixed").length} fixed · ${auctions.length} auction`}
        />
        <Stat label="Live auctions" value={auctions.length} sub="accepting bids now" />
        <Stat label="Market floor" value={`${floor} ETH`} sub="lowest active ask" />
      </div>

      <MarketplaceBrowser listings={listings} activity={activity} agentNames={agentNames} />
    </>
  );
}
