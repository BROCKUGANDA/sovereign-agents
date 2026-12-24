import { Hero } from "@/components/landing/hero";
import { Bento } from "@/components/landing/bento";
import { Showcase } from "@/components/landing/showcase";
import { Journey } from "@/components/landing/journey";
import { Destinations, ExchangeSpotlight } from "@/components/landing/destinations";
import { Trust, FinalCta } from "@/components/landing/trust";
import { AnnouncementsBanner } from "@/components/global/announcements-banner";
import { db, getAnnouncements, platformStats } from "@/lib/db";
import { getPlatformsWithStatusFast } from "@/lib/metaverse/status";

export const dynamic = "force-dynamic";

export default async function Home() {
  const stats = platformStats();
  const agents = db.agents.filter((a) => a.status !== "draft").slice(0, 8);
  const creators = db.creators;
  const platforms = getPlatformsWithStatusFast();
  const announcements = getAnnouncements(true).slice(0, 3);
  const topSales = db.activity
    .filter((a) => a.type === "sale" && a.agentId)
    .slice(0, 5)
    .map((a) => ({
      id: a.id,
      name: db.agents.find((x) => x.id === a.agentId)?.name ?? "Unknown",
      price: a.amountEth ?? 0,
      tokenId: db.agents.find((x) => x.id === a.agentId)?.tokenId,
    }));

  return (
    <>
      <AnnouncementsBanner initial={announcements} />
      <Hero stats={stats} />
      <Bento />
      <Showcase agents={agents} creators={creators} />
      <Journey />
      <Destinations platforms={platforms} />
      <ExchangeSpotlight stats={stats} topAgents={topSales} />
      <Trust />
      <FinalCta />
    </>
  );
}
