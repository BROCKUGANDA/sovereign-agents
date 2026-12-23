"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { GitCompare, Heart, LayoutGrid, List, Search, X } from "lucide-react";
import type { Agent, Creator } from "@/lib/types";
import { CATEGORIES, capById } from "@/lib/catalog";
import { formatNumber, truncateAddress } from "@/lib/format";
import { usePrefs } from "@/stores/prefs";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/badge";
import { Chip, Input } from "@/components/ui/input";
import { EmptyState, Panel } from "@/components/ui/panel";
import { LoadMore } from "@/components/ui/load-more";
import { EthPrice } from "@/components/ui/address";
import { AgentPortrait } from "@/components/ui/portrait";
import { AgentCard } from "@/components/ui/agent-card";
import { AdvancedFilters, type BrowserSortId } from "@/components/discovery/advanced-filters";
import { cn } from "@/lib/utils";

export interface BrowserListing {
  id: string;
  agentId: string;
  type: "fixed" | "auction";
  priceEth: number;
  topOfferEth?: number;
}

/* 12 cards per page — LoadMore (auto mode) reveals the next batch */
const PAGE_SIZE = 12;

/* ── full agent index browser: search + facets + sort + grid/list + favorites ── */

export function AgentsBrowser({
  agents,
  creators,
  listings,
  initialQuery = "",
  initialCategory = "all",
}: {
  agents: Agent[];
  creators: Creator[];
  listings: BrowserListing[];
  initialQuery?: string;
  initialCategory?: string;
}) {
  const [q, setQ] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);
  const [caps, setCaps] = useState<string[]>([]);
  const [rarity, setRarity] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [chain, setChain] = useState<string>("all");
  const [sort, setSort] = useState<BrowserSortId>("trending");

  /* view preference persists across sessions (localStorage via usePrefs) */
  const view = usePrefs((s) => s.exploreView);
  const setExploreView = usePrefs((s) => s.setExploreView);
  const compareCount = usePrefs((s) => s.compare.length);

  const creatorById = useMemo(() => new Map(creators.map((c) => [c.id, c])), [creators]);
  const listingByAgent = useMemo(() => {
    const m = new Map<string, BrowserListing>();
    for (const l of listings) m.set(l.agentId, l);
    return m;
  }, [listings]);

  const categoryValid = CATEGORIES.some((c) => c.id === category) ? category : "all";

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    let list = agents.filter((a) => {
      if (categoryValid !== "all" && a.category !== categoryValid) return false;
      if (rarity !== "all" && a.rarity !== rarity) return false;
      if (status !== "all" && a.status !== status) return false;
      if (chain !== "all" && String(a.chainId ?? "none") !== chain) return false;
      if (caps.length && !caps.every((c) => a.capabilities.includes(c))) return false;
      if (!term) return true;
      const creator = creatorById.get(a.creatorId);
      const hay = [
        a.name,
        a.tagline,
        a.description,
        a.rarity,
        creator?.name ?? "",
        creator?.handle ?? "",
        a.category,
        ...a.capabilities.flatMap((c) => [c, capById(c)?.label ?? "", capById(c)?.short ?? ""]),
        ...a.languages,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(term);
    });

    const price = (a: Agent) => a.lastSaleEth ?? 0;
    switch (sort) {
      case "trending":
        list = [...list].sort((a, b) => b.views - a.views);
        break;
      case "newest":
        list = [...list].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
        break;
      case "name":
        list = [...list].sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "favorited":
        list = [...list].sort((a, b) => b.favorites - a.favorites);
        break;
      case "price-high":
        list = [...list].sort((a, b) => price(b) - price(a));
        break;
      case "price-low":
        list = [...list].sort((a, b) => price(a) - price(b));
        break;
    }
    return list;
  }, [agents, q, categoryValid, rarity, status, chain, caps, sort, creatorById]);

  const filterSignature = `${q}|${categoryValid}|${caps.join(",")}|${rarity}|${status}|${chain}|${sort}`;
  const hasFilters =
    q.trim() !== "" ||
    categoryValid !== "all" ||
    caps.length > 0 ||
    rarity !== "all" ||
    status !== "all" ||
    chain !== "all";

  /* pagination restarts whenever the cut changes — adjusted during render
     (React's reset-on-change pattern) rather than in an effect */
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [lastSignature, setLastSignature] = useState(filterSignature);
  if (lastSignature !== filterSignature) {
    setLastSignature(filterSignature);
    setVisible(PAGE_SIZE);
  }

  const reset = () => {
    setQ("");
    setCategory("all");
    setCaps([]);
    setRarity("all");
    setStatus("all");
    setChain("all");
  };

  const toggleCap = (id: string) =>
    setCaps((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const clearAdvanced = () => {
    setCaps([]);
    setRarity("all");
    setStatus("all");
    setChain("all");
  };

  const cardPrice = (a: Agent) => {
    const l = listingByAgent.get(a.id);
    if (!l) return {};
    return l.type === "auction"
      ? { priceEth: l.topOfferEth ?? l.priceEth, listType: "auction" as const }
      : { priceEth: l.priceEth, listType: "fixed" as const };
  };

  const shown = results.slice(0, visible);

  return (
    <div className="space-y-6">
      {/* control deck */}
      <Panel className="space-y-5 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" aria-hidden />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search name, tagline, capability, creator…"
              aria-label="Search agents"
              className="pl-10"
            />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 rounded-xl border border-line bg-obsidian/70 p-1" role="group" aria-label="View mode">
              <button
                type="button"
                onClick={() => setExploreView("grid")}
                aria-label="Grid view"
                aria-pressed={view === "grid"}
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg transition-colors",
                  view === "grid" ? "bg-accent/15 text-accent" : "text-faint hover:text-ink"
                )}
              >
                <LayoutGrid className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setExploreView("list")}
                aria-label="List view"
                aria-pressed={view === "list"}
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg transition-colors",
                  view === "list" ? "bg-accent/15 text-accent" : "text-faint hover:text-ink"
                )}
              >
                <List className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {/* quick facet: discipline */}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
          <span className="micro mr-1 w-20 !text-[9px] text-faint">category</span>
          <Chip active={categoryValid === "all"} onClick={() => setCategory("all")}>
            All
          </Chip>
          {CATEGORIES.map((c) => (
            <Chip key={c.id} active={categoryValid === c.id} onClick={() => setCategory(c.id)}>
              {c.label}
            </Chip>
          ))}
        </div>

        {/* advanced facet deck: capability / rarity / status / chain + sort */}
        <AdvancedFilters
          caps={caps}
          rarity={rarity}
          status={status}
          chain={chain}
          sort={sort}
          onToggleCap={toggleCap}
          onRarity={setRarity}
          onStatus={setStatus}
          onChain={setChain}
          onSort={setSort}
          onClearAll={clearAdvanced}
        />
      </Panel>

      {/* result meta row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          <span className="font-display text-lg font-semibold text-ink">{results.length}</span>{" "}
          {results.length === 1 ? "agent" : "agents"} on this cut of the index
          {results.length > 0 && (
            <span className="text-faint">
              {" "}
              · showing {shown.length} of {results.length}
            </span>
          )}
          {hasFilters && <span className="text-faint"> · filters active</span>}
        </p>
        {hasFilters ? (
          <Button variant="ghost" size="sm" icon={<X className="size-3.5" />} onClick={reset}>
            Clear filters
          </Button>
        ) : (
          <span aria-hidden />
        )}
        <Button
          variant="outline"
          size="sm"
          icon={<GitCompare className="size-3.5" />}
          href="/compare"
          aria-label={`Open comparison — ${compareCount} of 4 slots filled`}
        >
          Compare{compareCount > 0 ? ` · ${compareCount}/4` : ""}
        </Button>
      </div>

      {/* results */}
      {results.length === 0 ? (
        <EmptyState
          icon={<Search className="size-8" />}
          title="No agents match this cut"
          description="Try loosening a filter — drop a capability, widen the rarity, or clear the search term. The constellation is bigger than any single query."
          action={
            <Button variant="outline" size="sm" onClick={reset}>
              Reset all filters
            </Button>
          }
        />
      ) : view === "grid" ? (
        <motion.div
          key={`grid-${filterSignature}`}
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.05 } } }}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {shown.map((a) => {
            const creator = creatorById.get(a.creatorId);
            const { priceEth, listType } = cardPrice(a);
            return (
              <motion.div
                key={a.id}
                variants={{
                  hidden: { opacity: 0, y: 18 },
                  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.21, 0.6, 0.35, 1] } },
                }}
              >
                <div className="relative h-full">
                  <AgentCard agent={a} creatorName={creator?.name} priceEth={priceEth} listType={listType} className="h-full" />
                  {/* engagement overlay — hearts + compare sit on the portrait, clear of the card link */}
                  <div
                    className={cn(
                      "absolute right-3 z-20 flex flex-col gap-2",
                      a.runtime.status === "online" ? "top-14" : "top-3"
                    )}
                  >
                    <FavoriteHeart agent={a} />
                    <CompareToggle agent={a} />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      ) : (
        <motion.div
          key={`list-${filterSignature}`}
          initial="hidden"
          animate="show"
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}
          className="space-y-2"
        >
          {shown.map((a) => {
            const creator = creatorById.get(a.creatorId);
            const l: BrowserListing | undefined = listingByAgent.get(a.id);
            const price = l
              ? l.type === "auction"
                ? { eth: l.topOfferEth ?? l.priceEth, label: "top bid" }
                : { eth: l.priceEth, label: "price" }
              : a.lastSaleEth
                ? { eth: a.lastSaleEth, label: "last sale" }
                : null;
            return (
              <motion.div
                key={a.id}
                variants={{
                  hidden: { opacity: 0, x: -14 },
                  show: { opacity: 1, x: 0, transition: { duration: 0.4, ease: [0.21, 0.6, 0.35, 1] } },
                }}
              >
                <div className="panel panel-hover group flex items-center">
                  <a href={`/agents/${a.id}`} className="flex min-w-0 flex-1 items-center gap-4 p-3">
                    <div className="relative size-20 shrink-0 overflow-hidden rounded-xl border border-line bg-void/60">
                      <AgentPortrait form={a.form} seed={a.id} className="size-full transition-transform duration-700 group-hover:scale-110" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-display text-[15px] font-semibold tracking-tight text-ink">{a.name}</span>
                        <StatusPill status={a.rarity} />
                        {a.runtime.status === "online" && <StatusPill status="online" />}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted">{a.tagline}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
                        <span className="truncate">
                          by <span className="text-muted">{creator?.name ?? "unknown"}</span>
                        </span>
                        <span className="font-mono">{formatNumber(a.views)} views</span>
                        <span className="font-mono">{formatNumber(a.favorites)} favs</span>
                        <span className="hidden gap-1.5 sm:flex">
                          {a.capabilities.slice(0, 2).map((c) => (
                            <span key={c} className="rounded-full border border-line bg-raised/50 px-2 py-0.5 font-mono text-[10px] text-muted">
                              {capById(c)?.short ?? c}
                            </span>
                          ))}
                        </span>
                      </div>
                    </div>
                    <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                      {price ? (
                        <>
                          <span className="micro !text-[8px] text-faint">{price.label}</span>
                          <EthPrice eth={price.eth} size="md" />
                        </>
                      ) : (
                        <span className="micro !text-[9px] text-faint">unlisted</span>
                      )}
                      <span className="micro !text-[8px] text-faint">owner {truncateAddress(a.owner, 3)}</span>
                    </div>
                  </a>
                  {/* engagement toggles — own touch targets, clear of the row link */}
                  <div className="flex shrink-0 flex-col items-center justify-center gap-1.5 pr-3">
                    <FavoriteHeart agent={a} />
                    <CompareToggle agent={a} />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      )}

      {/* pagination: 12 at a time, auto-reveal on scroll */}
      {results.length > 0 && (
        <LoadMore
          onLoad={() => setVisible((v) => v + PAGE_SIZE)}
          hasMore={visible < results.length}
          label="Load more agents"
          auto
        />
      )}
    </div>
  );
}

/* ── favorite heart (localStorage-persisted via usePrefs) ── */

function FavoriteHeart({ agent, className }: { agent: Agent; className?: string }) {
  const favorites = usePrefs((s) => s.favorites);
  const toggleFavorite = usePrefs((s) => s.toggleFavorite);
  const active = favorites.includes(agent.id);

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? `Remove ${agent.name} from favorites` : `Add ${agent.name} to favorites`}
      onClick={(e) => {
        /* keep the click off the card link — never the navigation */
        e.preventDefault();
        e.stopPropagation();
        toggleFavorite(agent.id);
      }}
      className={cn(
        "touch-target flex size-9 items-center justify-center rounded-full border backdrop-blur-sm transition-all duration-200 active:scale-90",
        active
          ? "border-accent/60 bg-accent/15 text-accent shadow-[0_0_18px_-6px_rgba(46,230,168,0.7)]"
          : "border-line bg-void/70 text-faint hover:border-magenta/40 hover:text-magenta",
        className
      )}
    >
      <Heart className={cn("size-4", active && "fill-current")} aria-hidden />
    </button>
  );
}

/* ── compare toggle — slots the agent into the /compare bench (max 4) ── */

function CompareToggle({ agent, className }: { agent: Agent; className?: string }) {
  const compare = usePrefs((s) => s.compare);
  const toggleCompare = usePrefs((s) => s.toggleCompare);
  const active = compare.includes(agent.id);

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? `Remove ${agent.name} from comparison` : `Add ${agent.name} to comparison`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleCompare(agent.id);
      }}
      className={cn(
        "touch-target flex size-9 items-center justify-center rounded-full border backdrop-blur-sm transition-all duration-200 active:scale-90",
        active
          ? "border-violet/60 bg-violet/15 text-violet shadow-[0_0_18px_-6px_rgba(143,123,255,0.7)]"
          : "border-line bg-void/70 text-faint hover:border-violet/40 hover:text-violet",
        className
      )}
    >
      <GitCompare className="size-4" aria-hidden />
    </button>
  );
}
