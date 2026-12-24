import type { Metadata } from "next";
import Link from "next/link";
import { db, platformStats, getActivity } from "@/lib/db";
import { CATEGORIES } from "@/lib/catalog";
import { formatNumber } from "@/lib/format";
import { TimeAgo } from "@/components/ui/time";
import type { Agent, Listing } from "@/lib/types";
import { PageHeader, SectionHeading, Stat, Panel } from "@/components/ui/panel";
import { ActivityRow } from "@/components/ui/agent-card";
import { Badge } from "@/components/ui/badge";
import { Identicon } from "@/components/ui/address";
import { ExploreSearch } from "@/components/discovery/explore-search";
import { RecentlyViewedRail } from "@/components/discovery/recently-viewed-rail";
import { DiscoveryRails } from "@/components/discovery/discovery-rails";
import type { RailItem } from "@/components/discovery/agent-rail";
import { Reveal } from "@/components/discovery/reveal";

export const dynamic = "force-dynamic";


export const metadata: Metadata = {
  title: "Explore",
  description:
    "Discovery hub of the living constellation — featured agents, trending signals, fresh mints, live activity and the creators shaping the open metaverse.",
};

function railPrice(listing: Listing | undefined): { priceEth?: number; listType?: "fixed" | "auction" } {
  if (!listing) return {};
  if (listing.type === "auction") {
    return { priceEth: listing.topOfferEth ?? listing.priceEth, listType: "auction" };
  }
  return { priceEth: listing.priceEth, listType: "fixed" };
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ rail?: string }>;
}) {
  const { rail } = await searchParams;
  const activeRail = rail === "trending" || rail === "recent" ? rail : "featured";
  const stats = platformStats();
  const publicAgents = db.agents.filter((a) => a.status !== "draft");
  const creators = db.creators;

  const creatorName = (id: string) => creators.find((c) => c.id === id)?.name;
  const listingOf = (agent: Agent) => db.listings.find((l) => l.agentId === agent.id && l.status === "active");

  const toRail = (a: Agent): RailItem => ({
    agent: {
      id: a.id,
      name: a.name,
      tagline: a.tagline,
      rarity: a.rarity,
      status: a.status,
      tokenId: a.tokenId,
      capabilities: a.capabilities.slice(0, 2),
      genesisTier: a.genesisTier,
      form: { type: a.form.type, primary: a.form.primary, secondary: a.form.secondary },
      runtime: { status: a.runtime.status },
    },
    creatorName: creatorName(a.creatorId),
    ...railPrice(listingOf(a)),
  });

  const featured = [...publicAgents].sort((a, b) => b.views - a.views).slice(0, 10).map(toRail);
  const trending = [...publicAgents].sort((a, b) => b.favorites - a.favorites).slice(0, 10).map(toRail);
  const recent = [...publicAgents]
    .filter((a) => a.mintedAt)
    .sort((a, b) => +new Date(b.mintedAt!) - +new Date(a.mintedAt!))
    .slice(0, 10)
    .map(toRail);

  const activity = getActivity(8);
  const agentById = new Map(db.agents.map((a) => [a.id, a]));
  const newCreators = [...creators].sort((a, b) => +new Date(b.joinedAt) - +new Date(a.joinedAt)).slice(0, 6);

  const categoryCounts = CATEGORIES.map((c) => ({
    ...c,
    count: publicAgents.filter((a) => a.category === c.id).length,
  }));

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      {/* ── header + search ── */}
      <Reveal>
        <PageHeader
          eyebrow="Discovery"
          title={
            <>
              Explore the <span className="text-spectrum">living constellation</span>
            </>
          }
          description="Every sovereign agent ever forged on the platform — indexed, ranked and streaming live signal. Start from what glows, or cut straight to the index."
        />
      </Reveal>

      <Reveal delay={0.08} className="mt-8">
        <ExploreSearch agentCount={publicAgents.length} creatorCount={creators.length} />
      </Reveal>

      {/* ── recently viewed (device-local history) ── */}
      <RecentlyViewedRail />

      {/* ── platform stats ── */}
      <Reveal delay={0.12} className="mt-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Agents minted" value={formatNumber(stats.agents)} sub={`floor from ${stats.floors} ETH`} />
          <Stat label="Exchange volume" value={`${stats.volumeEth.toLocaleString("en-US", { maximumFractionDigits: 1 })} ETH`} sub="all-time, settled on-chain" />
          <Stat label="Live deployments" value={formatNumber(stats.deployments)} sub="across the metaverse" />
          <Stat label="Creators" value={formatNumber(stats.creators)} sub={`${db.collections.length} collections`} />
        </div>
      </Reveal>

      {/* ── signal rails ── */}
      <section className="cv-auto mt-20">
        <Reveal>
          <SectionHeading
            eyebrow="Signal rails"
            title="What the constellation is looking at"
            description="Three live rails, re-ranked continuously — most viewed specimens, the agents collectors are favoriting hardest, and the freshest identities to leave the forge."
          />
        </Reveal>
        <Reveal delay={0.08} className="mt-10">
          <DiscoveryRails featured={featured} trending={trending} recent={recent} active={activeRail} />
        </Reveal>
      </section>

      {/* ── category browse ── */}
      <section className="cv-auto mt-20">
        <Reveal>
          <SectionHeading
            eyebrow="Disciplines"
            title="Browse by discipline"
            description="Nine operating domains, from deep research to security. Each card opens a pre-filtered cut of the agent index."
          />
        </Reveal>
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {categoryCounts.map((c, i) => (
            <Reveal key={c.id} delay={i * 0.04}>
              <Link
                prefetch={false}
                href={`/agents?category=${c.id}`}
                className="panel panel-hover group flex h-full flex-col justify-between gap-6 p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="micro text-faint">
                      {c.id} · {c.count} {c.count === 1 ? "agent" : "agents"}
                    </div>
                    <div className="mt-2 font-display text-xl font-semibold tracking-tight text-ink">
                      {c.label}
                    </div>
                  </div>
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-obsidian/60 text-faint transition-all duration-300 group-hover:border-accent/50 group-hover:text-accent">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-4" aria-hidden>
                      <path d="M7 17 17 7" />
                      <path d="M8 7h9v9" />
                    </svg>
                  </span>
                </div>
                <div className="micro !text-[9px] text-faint transition-colors group-hover:text-accent">
                  open in agent index →
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── live feed + new creators ── */}
      <section className="cv-auto mt-20 grid gap-6 lg:grid-cols-5">
        <Reveal className="lg:col-span-3">
          <Panel className="flex h-full flex-col p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="size-1.5 rounded-full bg-accent animate-pulse-glow" aria-hidden />
                <span className="micro micro-bright">Live feed</span>
              </div>
              <span className="micro !text-[9px] text-faint">latest {activity.length} events</span>
            </div>
            <div className="max-h-96 space-y-1 overflow-y-auto pr-1">
              {activity.map((ev) => {
                const agent = ev.agentId ? agentById.get(ev.agentId) : undefined;
                return <ActivityRow key={ev.id} event={ev} agentName={agent?.name} />;
              })}
            </div>
          </Panel>
        </Reveal>

        <Reveal delay={0.08} className="lg:col-span-2">
          <Panel className="flex h-full flex-col p-5">
            <div className="mb-4 flex items-center justify-between">
              <span className="micro micro-bright">Fresh on the platform</span>
              <span className="micro !text-[9px] text-faint">creators</span>
            </div>
            <div className="space-y-1">
              {newCreators.map((c) => (
                <Link
                  prefetch={false}
                  key={c.id}
                  href={`/creators/${c.id}`}
                  className="group flex items-center gap-3.5 rounded-xl border border-transparent px-3 py-3 transition-colors hover:border-line hover:bg-raised/30"
                >
                  <Identicon seed={c.address} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-ink">{c.name}</span>
                      {c.verified && <Badge tone="accent">verified</Badge>}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-faint">
                      @{c.handle} · joined <TimeAgo at={c.joinedAt} />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono text-xs text-accent">{formatNumber(c.followers)}</div>
                    <div className="micro !text-[8px] text-faint">followers</div>
                  </div>
                </Link>
              ))}
            </div>
          </Panel>
        </Reveal>
      </section>
    </div>
  );
}
