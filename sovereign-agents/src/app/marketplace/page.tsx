import { Suspense } from "react";
import { connection } from "next/server";
import { db, getActivity, getAgent, getCreator, getListings, platformStats } from "@/lib/db";
import { PageHeader, Skeleton, Stat } from "@/components/ui/panel";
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
    <div aria-busy="true" aria-label="Loading marketplace">
      <Skeleton className="h-3 w-44" />
      <Skeleton className="mt-5 h-12 w-full max-w-lg" />
      <Skeleton className="mt-4 h-4 max-w-xl" />
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px]" />
        ))}
      </div>
      <Skeleton className="mt-10 h-64" />
      <div className="mt-12 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-80" />
        ))}
      </div>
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
      agent,
      creatorName: getCreator(agent.creatorId)?.name ?? "unknown creator",
    });
  }

  const activity = getActivity(10);
  const agentNames: Record<string, string> = {};
  for (const a of db.agents) agentNames[a.id] = a.name;

  const stats = platformStats();
  const auctions = active.filter((l) => l.type === "auction");
  const floor = active.length ? Math.min(...active.map((l) => l.priceEth)) : 0;
  const vol24 = Math.max(1.2, Math.round(stats.volumeEth * 0.22 * 100) / 100);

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
        <Stat label="24h volume" value={`${vol24} ETH`} delta="+18.4%" sub="vs. yesterday" />
        <Stat
          label="Active listings"
          value={listings.length}
          sub={`${listings.filter((l) => l.type === "fixed").length} fixed · ${auctions.length} auction`}
        />
        <Stat label="Live auctions" value={auctions.length} delta="+2" sub="accepting bids now" />
        <Stat label="Market floor" value={`${floor} ETH`} sub="lowest active ask" />
      </div>

      <MarketplaceBrowser listings={listings} activity={activity} agentNames={agentNames} />
    </>
  );
}
