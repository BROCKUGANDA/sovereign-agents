"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { LayoutGrid, List, Search, X } from "lucide-react";
import type { Agent, Creator } from "@/lib/types";
import { CAPABILITIES, CATEGORIES, CHAINS, capById } from "@/lib/catalog";
import { formatNumber, truncateAddress } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/badge";
import { Chip, Input, Select } from "@/components/ui/input";
import { EmptyState, Panel } from "@/components/ui/panel";
import { EthPrice } from "@/components/ui/address";
import { AgentPortrait } from "@/components/ui/portrait";
import { AgentCard } from "@/components/ui/agent-card";
import { cn } from "@/lib/utils";

export interface BrowserListing {
  id: string;
  agentId: string;
  type: "fixed" | "auction";
  priceEth: number;
  topOfferEth?: number;
}

type SortId = "trending" | "viewed" | "newest" | "price-high" | "price-low";

const SORTS: { id: SortId; label: string }[] = [
  { id: "trending", label: "Trending" },
  { id: "viewed", label: "Most viewed" },
  { id: "newest", label: "Newest" },
  { id: "price-high", label: "Price: high to low" },
  { id: "price-low", label: "Price: low to high" },
];

const RARITIES = ["standard", "rare", "epic", "mythic"] as const;

/* ── full agent index browser: search + facets + sort + grid/list ── */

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
  const [chain, setChain] = useState<string>("all");
  const [sort, setSort] = useState<SortId>("trending");
  const [view, setView] = useState<"grid" | "list">("grid");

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
        list = [...list].sort((a, b) => b.favorites - a.favorites);
        break;
      case "viewed":
        list = [...list].sort((a, b) => b.views - a.views);
        break;
      case "newest":
        list = [...list].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
        break;
      case "price-high":
        list = [...list].sort((a, b) => price(b) - price(a));
        break;
      case "price-low":
        list = [...list].sort((a, b) => price(a) - price(b));
        break;
    }
    return list;
  }, [agents, q, categoryValid, rarity, chain, caps, sort, creatorById]);

  const filterSignature = `${q}|${categoryValid}|${caps.join(",")}|${rarity}|${chain}|${sort}`;
  const hasFilters =
    q.trim() !== "" || categoryValid !== "all" || caps.length > 0 || rarity !== "all" || chain !== "all";

  const reset = () => {
    setQ("");
    setCategory("all");
    setCaps([]);
    setRarity("all");
    setChain("all");
  };

  const toggleCap = (id: string) =>
    setCaps((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));

  const cardPrice = (a: Agent) => {
    const l = listingByAgent.get(a.id);
    if (!l) return {};
    return l.type === "auction"
      ? { priceEth: l.topOfferEth ?? l.priceEth, listType: "auction" as const }
      : { priceEth: l.priceEth, listType: "fixed" as const };
  };

  return (
    <div className="space-y-6">
      {/* control deck */}
      <Panel className="p-5">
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
            <Select value={sort} onChange={(e) => setSort(e.target.value as SortId)} aria-label="Sort agents" className="w-48">
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
            <div className="flex items-center gap-1 rounded-xl border border-line bg-obsidian/70 p-1" role="group" aria-label="View mode">
              <button
                type="button"
                onClick={() => setView("grid")}
                aria-label="Grid view"
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg transition-colors",
                  view === "grid" ? "bg-accent/15 text-accent" : "text-faint hover:text-ink"
                )}
              >
                <LayoutGrid className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                aria-label="List view"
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

        {/* facets */}
        <div className="mt-5 space-y-4 border-t border-line pt-5">
          <div className="flex flex-wrap items-center gap-2">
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

          <div className="flex flex-wrap items-center gap-2">
            <span className="micro mr-1 w-20 !text-[9px] text-faint">capability</span>
            <Chip active={caps.length === 0} onClick={() => setCaps([])}>
              All
            </Chip>
            {CAPABILITIES.map((c) => (
              <Chip key={c.id} active={caps.includes(c.id)} onClick={() => toggleCap(c.id)}>
                {c.short}
              </Chip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="micro mr-1 w-20 !text-[9px] text-faint">rarity</span>
            <Chip active={rarity === "all"} onClick={() => setRarity("all")}>
              All
            </Chip>
            {RARITIES.map((r) => (
              <Chip key={r} active={rarity === r} onClick={() => setRarity(r)}>
                {r.charAt(0).toUpperCase() + r.slice(1)}
              </Chip>
            ))}
            <span className="micro ml-6 mr-1 w-14 !text-[9px] text-faint">chain</span>
            <Chip active={chain === "all"} onClick={() => setChain("all")}>
              All
            </Chip>
            {CHAINS.map((c) => (
              <Chip key={c.id} active={chain === String(c.id)} onClick={() => setChain(String(c.id))}>
                {c.name}
              </Chip>
            ))}
          </div>
        </div>
      </Panel>

      {/* result meta row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          <span className="font-display text-lg font-semibold text-ink">{results.length}</span>{" "}
          {results.length === 1 ? "agent" : "agents"} on this cut of the index
          {hasFilters && <span className="text-faint"> · filters active</span>}
        </p>
        {hasFilters && (
          <Button variant="ghost" size="sm" icon={<X className="size-3.5" />} onClick={reset}>
            Clear filters
          </Button>
        )}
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
          {results.map((a) => {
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
                <AgentCard agent={a} creatorName={creator?.name} priceEth={priceEth} listType={listType} className="h-full" />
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
          {results.map((a) => {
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
              <motion.a
                key={a.id}
                href={`/agents/${a.id}`}
                variants={{
                  hidden: { opacity: 0, x: -14 },
                  show: { opacity: 1, x: 0, transition: { duration: 0.4, ease: [0.21, 0.6, 0.35, 1] } },
                }}
                className="panel panel-hover group flex items-center gap-4 p-3"
              >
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
              </motion.a>
            );
          })}
        </motion.div>
      )}
    </div>
  );
}
