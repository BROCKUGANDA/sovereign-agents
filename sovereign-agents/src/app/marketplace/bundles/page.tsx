import { Button } from "@/components/ui/button";
import { PageHeader, Stat } from "@/components/ui/panel";
import { BundlesMarket, type BundleView } from "@/components/marketplace/bundles-market";
import { getAgent, getBundles } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Agent Bundles · Sovereign Exchange",
  description: "Trade grouped bundles of sovereign agent NFTs. Each item settles through its own signed on-chain order.",
};

export default function BundlesPage() {
  const active = getBundles().filter((b) => b.status === "active");
  const bundles: BundleView[] = active.map((b) => ({
    id: b.id,
    name: b.name,
    description: b.description,
    seller: b.seller,
    priceEth: b.priceEth,
    status: b.status,
    createdAt: b.createdAt,
    items: b.items.map((item) => {
      const agent = getAgent(item.agentId);
      return {
        agentId: item.agentId,
        name: agent?.name ?? item.agentId,
        tagline: agent?.tagline ?? "",
        rarity: agent?.rarity ?? "standard",
        tokenId: agent?.tokenId,
        priceEth: item.priceEth,
        hasOrder: !!item.order,
        order: item.order,
      };
    }),
  }));
  const totalValue = bundles.reduce((s, b) => s + b.priceEth, 0);

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Sovereign exchange · bundles"
        title={<>Agent <span className="text-spectrum">Bundles</span></>}
        description="Group multiple sovereign agents into one listing. Every item carries its own EIP-712 sell order and settles atomically through AgentMarketplace.fillOrder."
        actions={
          <>
            <Button variant="secondary" href="/marketplace">All listings</Button>
            <Button variant="secondary" href="/marketplace/equipment">Equipment market</Button>
          </>
        }
      />
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Active bundles" value={bundles.length} sub="grouped listings" />
        <Stat label="Agents in bundles" value={bundles.reduce((s, b) => s + b.items.length, 0)} sub="signed orders ready" />
        <Stat label="Bundle value" value={`${Math.round(totalValue * 100) / 100} ETH`} sub="sum of active asks" />
      </div>
      <div className="mt-8">
        <BundlesMarket initialBundles={bundles} />
      </div>
    </div>
  );
}
