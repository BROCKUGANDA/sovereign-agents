"use client";

import { useState, useSyncExternalStore } from "react";
import { Bookmark, BookmarkCheck, Store } from "lucide-react";
import { usePrefs } from "@/stores/prefs";
import { useApi } from "@/components/dashboard/data";
import { EmptyState, PageHeader } from "@/components/ui/panel";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SkeletonCard } from "@/components/ui/skeleton";
import { EthPrice } from "@/components/ui/address";
import { AgentPortrait } from "@/components/ui/portrait";
import { useToast } from "@/components/ui/toast";
import { TimeUntil } from "@/components/ui/time";
import type { AgentForm, Listing, Rarity } from "@/lib/types";

/* ── watchlist view ───────────────────────────────────────
   Watched listings live in usePrefs().watchlist (localStorage);
   they are hydrated with live listing + agent data through
   GET /api/watchlist?ids=… */

interface WatchItem {
  listing: Listing;
  agent: { id: string; name: string; tagline: string; form: AgentForm; rarity: Rarity; tokenId?: string } | null;
}

const emptySubscribe = () => () => {};
function useMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function WatchlistView() {
  const mounted = useMounted();
  const watchlist = usePrefs((s) => s.watchlist);
  const toggleWatch = usePrefs((s) => s.toggleWatch);
  const { toast } = useToast();

  const ids = mounted ? watchlist : [];
  const url = ids.length > 0 ? `/api/watchlist?ids=${ids.map(encodeURIComponent).join(",")}` : null;
  const { data, loading } = useApi<{ items: WatchItem[] }>(url);

  const [removing, setRemoving] = useState<string | null>(null);

  const items = data?.items ?? [];

  const unwatch = (item: WatchItem) => {
    if (removing) return;
    setRemoving(item.listing.id);
    toggleWatch(item.listing.id);
    toast({
      kind: "info",
      title: "Removed from watchlist",
      body: `${item.agent?.name ?? "The listing"} is no longer being tracked.`,
    });
    setRemoving(null);
  };

  const showSkeleton = !mounted || (ids.length > 0 && loading && !data);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Exchange"
        title="Watchlist"
        description="Exchange listings you are tracking — prices, auction countdowns and status, refreshed on every visit."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={ids.length > 0 ? "accent" : "neutral"} dot={ids.length > 0}>
              {ids.length} watched
            </Badge>
            <Button href="/marketplace" variant="secondary" size="sm" icon={<Store className="size-3.5" />}>
              Browse exchange
            </Button>
          </div>
        }
      />

      {showSkeleton ? (
        <div className="grid gap-5 sm:grid-cols-2">
          {Array.from({ length: Math.max(2, Math.min(4, ids.length)) }, (_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : ids.length === 0 ? (
        <EmptyState
          icon={<Bookmark className="size-8" />}
          title="Nothing on watch yet"
          description="Watch fixed-price listings and auctions from the exchange and their live details will gather here."
          action={
            <Button href="/marketplace" variant="primary" icon={<Store className="size-4" />}>
              Browse the exchange
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<BookmarkCheck className="size-8" />}
          title="Watched listings unavailable"
          description="None of the listings you watched are still on the exchange — they may have sold, expired or been cancelled."
          action={
            <Button href="/marketplace" variant="outline">
              Find new listings
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {items.map((item) => {
            const price = item.listing.type === "auction" ? item.listing.topOfferEth ?? item.listing.priceEth : item.listing.priceEth;
            const name = item.agent?.name ?? "Unknown agent";
            return (
              <div key={item.listing.id} className="space-y-2.5">
                <a
                  href={`/agents/${item.agent?.id ?? ""}`}
                  className="panel panel-hover group block overflow-hidden"
                  aria-label={`View ${name}`}
                >
                  <div className="flex items-center gap-4 p-4">
                    <div className="size-16 shrink-0 overflow-hidden rounded-xl border border-line bg-void/60">
                      {item.agent && <AgentPortrait form={item.agent.form} seed={item.agent.id} className="size-full" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-display text-[15px] font-semibold tracking-tight text-ink">{name}</h3>
                        {item.agent && <StatusPill status={item.agent.rarity} />}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {item.agent?.tagline ?? "Listing's agent is no longer on the network"}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge tone={item.listing.type === "auction" ? "violet" : "cyan"}>{item.listing.type}</Badge>
                        <StatusPill status={item.listing.status} />
                        {item.listing.type === "auction" && item.listing.endsAt && (
                          <span className="font-mono text-[10px] text-faint"><TimeUntil at={item.listing.endsAt} prefix="ends in " /></span>
                        )}
                        {item.listing.type === "fixed" && item.listing.topOfferEth !== undefined && (
                          <span className="font-mono text-[10px] text-faint">top offer {item.listing.topOfferEth} ETH</span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <MicroLabel className="!text-[8px]">{item.listing.type === "auction" ? "top bid" : "price"}</MicroLabel>
                      <EthPrice eth={price} size="sm" className="mt-1 block" />
                    </div>
                  </div>
                </a>
                <div className="flex items-center gap-2">
                  <Button
                    href={`/marketplace/${item.listing.id}`}
                    variant="secondary"
                    size="sm"
                    className="flex-1"
                    icon={<Store className="size-3.5" />}
                  >
                    View listing
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    icon={<BookmarkCheck className="size-3.5" />}
                    onClick={() => unwatch(item)}
                    disabled={removing === item.listing.id}
                    aria-label={`Stop watching ${name} listing`}
                  >
                    Unwatch
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
