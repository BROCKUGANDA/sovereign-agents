import { Button } from "@/components/ui/button";
import { PageHeader, Stat } from "@/components/ui/panel";
import { EquipmentMarket } from "@/components/marketplace/equipment-market";
import { getEquipmentListings } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Equipment Market · Sovereign Exchange",
  description: "Trade ERC-1155 equipment editions for sovereign agents. List from your vault or acquire editions for your agents.",
};

export default function EquipmentMarketPage() {
  const active = getEquipmentListings().filter((l) => l.status === "active");
  const units = active.reduce((s, l) => s + l.quantity, 0);
  const floor = active.length ? Math.min(...active.map((l) => l.priceEth)) : 0;
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Sovereign exchange · equipment"
        title={<>Equipment <span className="text-spectrum">Market</span></>}
        description="A secondary market for ERC-1155 equipment editions — cores, halos, trails and sigils. Listing escrows units from the seller vault; purchases credit the buyer's vault ledger."
        actions={
          <>
            <Button variant="secondary" href="/marketplace">All listings</Button>
            <Button variant="secondary" href="/marketplace/bundles">Agent bundles</Button>
          </>
        }
      />
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <Stat label="Active listings" value={active.length} sub="equipment editions" />
        <Stat label="Units for sale" value={units} sub="escrowed in listings" />
        <Stat label="Floor price" value={`${floor} ETH`} sub="lowest per-unit ask" />
      </div>
      <EquipmentMarket />
    </div>
  );
}
