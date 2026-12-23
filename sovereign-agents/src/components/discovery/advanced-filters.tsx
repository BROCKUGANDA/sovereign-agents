"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { CAPABILITIES, CHAINS } from "@/lib/catalog";
import { NetworkLogo } from "@/components/ui/network-logo";
import { Chip, Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/* ── advanced facet deck for the agent index ─────────────
   Capability (multi-select), rarity, status and chain facets
   plus the sort control. Collapsible — starts collapsed on
   mobile viewports, expanded on lg+. Lifted state lives in
   the parent (AgentsBrowser). */

export type BrowserSortId = "trending" | "newest" | "name" | "favorited" | "price-high" | "price-low";

export const BROWSER_SORTS: { id: BrowserSortId; label: string }[] = [
  { id: "trending", label: "Trending — most viewed" },
  { id: "newest", label: "Newest first" },
  { id: "name", label: "Name A–Z" },
  { id: "favorited", label: "Most favorited" },
  { id: "price-high", label: "Price: high to low" },
  { id: "price-low", label: "Price: low to high" },
];

export const BROWSER_RARITIES = ["standard", "rare", "epic", "mythic"] as const;
export const BROWSER_STATUSES = ["minted", "deployed"] as const;

export interface AdvancedFiltersProps {
  caps: string[];
  rarity: string;
  status: string;
  chain: string;
  sort: BrowserSortId;
  onToggleCap: (id: string) => void;
  onRarity: (v: string) => void;
  onStatus: (v: string) => void;
  onChain: (v: string) => void;
  onSort: (v: BrowserSortId) => void;
  onClearAll: () => void;
}

/* live viewport probe — the deck defaults open on lg+ (reactive to resizes) */
const DESKTOP_QUERY = "(min-width: 1024px)";
let desktopMq: MediaQueryList | null = null;
function subscribeDesktop(onChange: () => void) {
  const mq = (desktopMq ??= window.matchMedia(DESKTOP_QUERY));
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const readDesktop = () => (desktopMq ??= window.matchMedia(DESKTOP_QUERY)).matches;

export function AdvancedFilters({
  caps,
  rarity,
  status,
  chain,
  sort,
  onToggleCap,
  onRarity,
  onStatus,
  onChain,
  onSort,
  onClearAll,
}: AdvancedFiltersProps) {
  const panelId = useId();
  /* collapsed on mobile by default, open on lg+ — until the user overrides */
  const isDesktop = useSyncExternalStore(subscribeDesktop, readDesktop, () => false);
  const [userOpen, setUserOpen] = useState<boolean | null>(null);
  const open = userOpen ?? isDesktop;

  const activeCount =
    caps.length + (rarity !== "all" ? 1 : 0) + (status !== "all" ? 1 : 0) + (chain !== "all" ? 1 : 0);

  return (
    <div className="rounded-xl border border-line bg-obsidian/40 p-4">
      {/* header: disclosure toggle + sort (always reachable, even collapsed) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setUserOpen(!open)}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex touch-target items-center gap-2.5 rounded-lg text-sm font-medium text-ink transition-colors hover:text-accent"
        >
          <SlidersHorizontal className="size-4 text-accent" aria-hidden />
          Advanced filters
          {activeCount > 0 && (
            <span className="rounded-full border border-accent/40 bg-accent/10 px-2 py-0.5 font-mono text-[10px] text-accent">
              {activeCount} active
            </span>
          )}
          <ChevronDown className={cn("size-4 text-faint transition-transform duration-300", open && "rotate-180")} aria-hidden />
        </button>

        <div className="flex items-center gap-2">
          <span className="micro !text-[9px] text-faint" aria-hidden>
            sort
          </span>
          <Select
            value={sort}
            onChange={(e) => onSort(e.target.value as BrowserSortId)}
            aria-label="Sort agents"
            className="h-9 w-52"
          >
            {BROWSER_SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* collapsible facet body */}
      {open && (
        <div id={panelId} className="mt-4 space-y-4 border-t border-line pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="micro mr-1 w-20 shrink-0 !text-[9px] text-faint">capability</span>
            <Chip active={caps.length === 0} onClick={() => caps.forEach(onToggleCap)}>
              All
            </Chip>
            {CAPABILITIES.map((c) => (
              <Chip key={c.id} active={caps.includes(c.id)} onClick={() => onToggleCap(c.id)}>
                {c.short}
              </Chip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="micro mr-1 w-20 shrink-0 !text-[9px] text-faint">rarity</span>
            <Chip active={rarity === "all"} onClick={() => onRarity("all")}>
              All
            </Chip>
            {BROWSER_RARITIES.map((r) => (
              <Chip key={r} active={rarity === r} onClick={() => onRarity(r)}>
                {r.charAt(0).toUpperCase() + r.slice(1)}
              </Chip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="micro mr-1 w-20 shrink-0 !text-[9px] text-faint">status</span>
            <Chip active={status === "all"} onClick={() => onStatus("all")}>
              All
            </Chip>
            {BROWSER_STATUSES.map((s) => (
              <Chip key={s} active={status === s} onClick={() => onStatus(s)}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </Chip>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="micro mr-1 w-20 shrink-0 !text-[9px] text-faint">chain</span>
            <Chip active={chain === "all"} onClick={() => onChain("all")}>
              All
            </Chip>
            {CHAINS.map((c) => (
              <Chip key={c.id} active={chain === String(c.id)} onClick={() => onChain(String(c.id))}>
                <span className="inline-flex items-center gap-1.5">
                  <NetworkLogo chainId={c.id} size={12} />
                  {c.name}
                </span>
              </Chip>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <p className="text-xs text-faint" aria-live="polite">
              {activeCount === 0
                ? "No advanced filters active — the full index is in view"
                : `${activeCount} advanced ${activeCount === 1 ? "filter" : "filters"} active`}
            </p>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex touch-target items-center gap-1.5 rounded-lg text-xs font-medium text-muted transition-colors hover:text-danger"
              >
                <X className="size-3.5" aria-hidden />
                Clear advanced filters
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
