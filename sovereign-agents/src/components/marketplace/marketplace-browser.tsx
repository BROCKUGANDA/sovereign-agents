"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Search, SlidersHorizontal } from "lucide-react";
import type { ActivityEvent, Agent } from "@/lib/types";
import { CATEGORIES } from "@/lib/catalog";
import { GENESIS_TIERS, tierForAgent } from "@/lib/genesis";
import { AgentCard, ActivityRow } from "@/components/ui/agent-card";
import { AgentPortrait } from "@/components/ui/portrait";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, Panel } from "@/components/ui/panel";
import { Chip, Input, Select } from "@/components/ui/input";
import { EthPrice } from "@/components/ui/address";
import { Countdown, useCountdownMs } from "./countdown";
import { WatchButton } from "./watch-button";
import type { ReactNode } from "react";

/* ── data shapes ─────────────────────────────────────────── */

export interface ListingView {
  id: string;
  agentId: string;
  type: "fixed" | "auction";
  priceEth: number;
  topOfferEth?: number;
  endsAt?: string;
  offerCount: number;
  status: string;
  createdAt: string;
  agent: Agent;
  creatorName: string;
  /** Server-resolved genesis metadata (authoritative tier/source/edition). */
  genesisTier?: string;
  originLabel?: string;
  editionLabel?: string;
  verifiedRank?: string;
  verifiedCapabilities?: string[];
  exhibitionOnly?: boolean;
}

const RARITIES = ["standard", "rare", "epic", "mythic"] as const;

const SORTS = [
  { id: "newest", label: "Newest" },
  { id: "price-asc", label: "Price · low to high" },
  { id: "price-desc", label: "Price · high to low" },
  { id: "ending-soon", label: "Ending soon · auctions" },
  { id: "viewed", label: "Most viewed" },
];

function displayPrice(l: ListingView): number {
  return l.type === "auction" ? l.topOfferEth ?? l.priceEth : l.priceEth;
}

/* ── browser ─────────────────────────────────────────────── */

export function MarketplaceBrowser({
  listings,
  activity,
  agentNames,
}: {
  listings: ListingView[];
  activity: ActivityEvent[];
  agentNames: Record<string, string>;
}) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"all" | "fixed" | "auction">("all");
  const [category, setCategory] = useState("all");
  const [rarities, setRarities] = useState<string[]>([]);
  const [tiers, setTiers] = useState<string[]>([]);
  const [origin, setOrigin] = useState("all");
  const [capability, setCapability] = useState("all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState("newest");

  /* live activity — polled so the feed keeps streaming */
  const [liveActivity, setLiveActivity] = useState<ActivityEvent[]>(activity);
  const [lastActivityProp, setLastActivityProp] = useState(activity);
  if (activity !== lastActivityProp) {
    setLastActivityProp(activity);
    setLiveActivity(activity);
  }
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const r = await fetch("/api/activity?limit=10");
        if (r.ok) {
          const d = (await r.json()) as { activity: ActivityEvent[] };
          setLiveActivity(d.activity);
        }
      } catch {
        /* offline-safe */
      }
    }, 20_000);
    return () => clearInterval(t);
  }, []);

  /* featured auction — ending soonest */
  const featured = useMemo(
    () =>
      listings
        .filter((l) => l.type === "auction" && l.endsAt)
        .sort((a, b) => new Date(a.endsAt!).getTime() - new Date(b.endsAt!).getTime())[0],
    [listings]
  );

  /* market summary strip — computed from the active listings prop */
  const market = useMemo(() => {
    const fixed = listings.filter((l) => l.type === "fixed");
    const auctions = listings.filter((l) => l.type === "auction");
    const floor = fixed.length ? Math.min(...fixed.map((l) => l.priceEth)) : null;
    const topOffer = listings.reduce((m, l) => Math.max(m, l.topOfferEth ?? 0), 0);
    return { total: listings.length, fixed: fixed.length, auctions: auctions.length, floor, topOffer };
  }, [listings]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = listings.filter((l) => {
      if (type !== "all" && l.type !== type) return false;
      if (category !== "all" && l.agent.category !== category) return false;
      if (rarities.length && !rarities.includes(l.agent.rarity)) return false;
      if (tiers.length && !tiers.includes(l.genesisTier ?? tierForAgent(l.agent).id)) return false;
      if (origin !== "all" && (l.agent.genesisSource ?? "legacy") !== origin) return false;
      if (capability !== "all" && !(l.verifiedCapabilities ?? []).includes(capability)) return false;
      if (verifiedOnly && (l.verifiedCapabilities ?? []).length === 0) return false;
      if (q) {
        const hay = `${l.agent.name} ${l.agent.tagline} ${l.creatorName} ${l.agent.capabilities.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    out = [...out].sort((a, b) => {
      if (sort === "price-asc") return displayPrice(a) - displayPrice(b);
      if (sort === "price-desc") return displayPrice(b) - displayPrice(a);
      if (sort === "ending-soon") {
        /* auctions by endsAt ascending; listings without an end date follow */
        const endA = a.endsAt ? new Date(a.endsAt).getTime() : Infinity;
        const endB = b.endsAt ? new Date(b.endsAt).getTime() : Infinity;
        if (endA !== endB) return endA - endB;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sort === "viewed") return b.agent.views - a.agent.views;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    return out;
  }, [listings, query, type, category, rarities, tiers, origin, capability, verifiedOnly, sort]);

  const toggleRarity = (r: string) =>
    setRarities((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));

  const toggleTier = (t: string) =>
    setTiers((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  return (
    <div>
      {/* featured auction banner */}
      {featured && <FeaturedAuction listing={featured} />}

      <div className="mt-12 grid gap-10 lg:grid-cols-[264px_minmax(0,1fr)]">
        {/* live activity sidebar */}
        <aside className="hidden self-start lg:sticky lg:top-24 lg:block">
          <ActivityFeed events={liveActivity} agentNames={agentNames} />
        </aside>

        <div className="min-w-0">
          {/* filter bar */}
          <Panel className="p-4 md:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search agents, creators, capabilities…"
                  className="pl-10"
                  aria-label="Search listings"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Chip active={type === "all"} onClick={() => setType("all")}>All</Chip>
                <Chip active={type === "fixed"} onClick={() => setType("fixed")}>Fixed price</Chip>
                <Chip active={type === "auction"} onClick={() => setType("auction")}>Auction</Chip>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-label="Filter by category"
                  className="h-10 w-44"
                >
                  <option value="all">All categories</option>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </Select>
                <Select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  aria-label="Sort listings"
                  className="h-10 w-48"
                >
                  {SORTS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <label className="flex items-center gap-1.5 text-[11px] text-muted">
                <span className="micro text-faint">origin</span>
                <Select value={origin} onChange={(e) => setOrigin(e.target.value)} aria-label="Filter by genesis origin" className="h-8 w-44 text-xs">
                  <option value="all">All origins</option>
                  <option value="creator">Creator Genesis</option>
                  <option value="official_collection">Official Collection</option>
                  <option value="template">Template Genesis</option>
                  <option value="import">External Import</option>
                  <option value="collaborative">Collaborative Genesis</option>
                  <option value="legacy">Legacy (pre-policy)</option>
                </Select>
              </label>
              <label className="flex items-center gap-1.5 text-[11px] text-muted">
                <span className="micro text-faint">verified capability</span>
                <Select value={capability} onChange={(e) => setCapability(e.target.value)} aria-label="Filter by verified capability" className="h-8 w-40 text-xs">
                  <option value="all">Any</option>
                  {["coding", "game", "reasoning", "research", "content", "assistant"].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </label>
              <Chip active={verifiedOnly} onClick={() => setVerifiedOnly((v) => !v)}>Verified only</Chip>
              <span className="micro flex items-center gap-1.5 text-faint">
                <SlidersHorizontal className="size-3" /> rarity
              </span>
              {RARITIES.map((r) => (
                <Chip key={r} active={rarities.includes(r)} onClick={() => toggleRarity(r)}>
                  {r}
                </Chip>
              ))}
              <span className="ml-3 micro flex items-center gap-1.5 text-faint">genesis</span>
              {GENESIS_TIERS.map((t) => (
                <Chip key={t.id} active={tiers.includes(t.id)} onClick={() => toggleTier(t.id)}>
                  ✦ {t.name}
                </Chip>
              ))}
              <span className="ml-auto font-mono text-[10px] uppercase tracking-wider text-faint">
                {filtered.length} / {listings.length} listings
              </span>
            </div>
          </Panel>

          {/* market summary strip */}
          <section aria-label="Exchange summary" className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatMini label="active listings" value={market.total} sub="live on the exchange" />
            <StatMini label="auctions" value={market.auctions} sub="accepting bids" />
            <StatMini
              label="floor price"
              value={<EthPrice eth={market.floor ?? undefined} className="font-display text-xl font-semibold tracking-tight" />}
              sub="lowest fixed ask"
            />
            <StatMini
              label="top offer"
              value={
                <EthPrice
                  eth={market.topOffer > 0 ? market.topOffer : undefined}
                  className="font-display text-xl font-semibold tracking-tight"
                />
              }
              sub="highest active bid"
            />
          </section>

          {/* listing grid */}
          {filtered.length === 0 ? (
            <EmptyState
              className="mt-6"
              icon={<Search className="size-8" />}
              title="No listings match these filters"
              description="Try widening the search, clearing rarity filters or switching listing type — the exchange restocks continuously."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setQuery("");
                    setType("all");
                    setCategory("all");
                    setRarities([]);
                    setTiers([]);
                    setOrigin("all");
                    setCapability("all");
                    setVerifiedOnly(false);
                    setSort("newest");
                  }}
                >
                  Reset filters
                </Button>
              }
            />
          ) : (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((l, i) => (
                <motion.div
                  key={l.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: Math.min(i * 0.04, 0.3) }}
                >
                  <ListingCard listing={l} />
                </motion.div>
              ))}
            </div>
          )}

          {/* activity on mobile */}
          <div className="mt-10 lg:hidden">
            <ActivityFeed events={liveActivity} agentNames={agentNames} />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── featured auction banner ─────────────────────────────── */

function FeaturedAuction({ listing }: { listing: ListingView }) {
  const ms = useCountdownMs(listing.endsAt);
  if (ms !== null && ms <= 0) return null;
  const top = listing.topOfferEth ?? listing.priceEth;
  return (
    <Panel glow className="relative mt-10 overflow-hidden">
      <div
        className="pointer-events-none absolute inset-y-0 right-0 w-[58%] opacity-90"
        style={{ maskImage: "linear-gradient(to left, #000 48%, transparent 100%)", WebkitMaskImage: "linear-gradient(to left, #000 48%, transparent 100%)" }}
        aria-hidden="true"
      >
        <AgentPortrait form={listing.agent.form} seed={listing.agent.id} className="size-full scale-125" />
      </div>
      <div className="step-dots pointer-events-none absolute inset-0 opacity-40" />
      <div className="relative max-w-2xl p-6 md:p-10">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone="gold" dot>live auction</Badge>
          <MicroLabel>ending soonest · {listing.offerCount} bids</MicroLabel>
        </div>
        <h2 className="mt-4 font-display text-3xl font-semibold tracking-tight text-ink md:text-5xl">
          {listing.agent.name}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted md:text-[15px]">{listing.agent.tagline}</p>
        <div className="mt-8 flex flex-wrap items-end gap-x-12 gap-y-5">
          <div>
            <div className="micro">current top bid</div>
            <EthPrice eth={top} size="lg" usd className="mt-1.5" />
          </div>
          <div>
            <div className="micro">ends in</div>
            <Countdown
              iso={listing.endsAt}
              className="mt-1.5 block font-display text-2xl font-semibold text-ink"
            />
          </div>
        </div>
        <Button variant="primary" size="lg" href={`/marketplace/${listing.id}`} className="mt-8">
          View auction
        </Button>
      </div>
    </Panel>
  );
}

/* ── listing card wrapper (auction treatment + link overlay) ── */

function ListingCard({ listing }: { listing: ListingView }) {
  const isAuction = listing.type === "auction";
  return (
    <div className="relative [&>a]:rounded-b-none">
      <AgentCard
        agent={listing.agent}
        creatorName={listing.creatorName}
        priceEth={displayPrice(listing)}
        listType={listing.type}
        verifiedRank={listing.verifiedRank}
        verifiedCapabilities={listing.verifiedCapabilities}
        exhibitionOnly={listing.exhibitionOnly}
        originLabel={listing.originLabel}
        editionLabel={listing.editionLabel}
      />
      {/* watchlist toggle — floats above the card link overlay */}
      <WatchButton
        listingId={listing.id}
        agentName={listing.agent.name}
        className="absolute right-3 top-11 z-20 border-line bg-void/70 backdrop-blur"
      />
      {isAuction && (
        <div className="pointer-events-none relative z-20 -mt-px flex items-center justify-between rounded-b-2xl border-x border-b border-gold/35 bg-gold/[0.06] px-4 py-2.5">
          <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.24em] text-gold">
            Auction
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[10px] text-gold/90">
            <span className="size-1.5 animate-pulse-glow rounded-full bg-gold" />
            <Countdown iso={listing.endsAt} withSeconds={false} /> left
          </span>
        </div>
      )}
      <Link
        href={`/marketplace/${listing.id}`}
        className="absolute inset-0 z-10"
        aria-label={`View ${listing.agent.name} listing on the Sovereign Exchange`}
      >
        <span className="sr-only">Open listing {listing.id}</span>
      </Link>
    </div>
  );
}

/* ── compact stat card for the summary strip ── */

function StatMini({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) {
  return (
    <div className="panel p-4">
      <div className="micro">{label}</div>
      <div className="mt-1.5 font-display text-xl font-semibold tracking-tight text-ink">{value}</div>
      {sub && <div className="mt-1 text-[11px] text-faint">{sub}</div>}
    </div>
  );
}

/* ── activity feed ───────────────────────────────────────── */

function ActivityFeed({ events, agentNames }: { events: ActivityEvent[]; agentNames: Record<string, string> }) {
  return (
    <Panel className="p-5">
      <div className="flex items-center justify-between">
        <MicroLabel bright>Live activity</MicroLabel>
        <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.18em] text-accent">
          <span className="size-1.5 animate-pulse-glow rounded-full bg-accent" />
          streaming
        </span>
      </div>
      <div className="mt-4 max-h-[600px] space-y-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
        {events.length === 0 ? (
          <p className="py-8 text-center text-xs text-faint">Awaiting first market event…</p>
        ) : (
          events.map((e) => <ActivityRow key={e.id} event={e} agentName={e.agentId ? agentNames[e.agentId] : undefined} />)
        )}
      </div>
      <Link
        href="/scan"
        className="mt-4 block border-t border-line pt-3 text-center font-mono text-[10px] uppercase tracking-[0.18em] text-faint transition-colors hover:text-accent"
      >
        Full ledger on Sovereign Scan
      </Link>
    </Panel>
  );
}

/* re-export for page composition */
export { displayPrice };
