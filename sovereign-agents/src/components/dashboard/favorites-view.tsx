"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Compass, Heart, HeartOff, Star } from "lucide-react";
import { usePrefs } from "@/stores/prefs";
import { useApi } from "@/components/dashboard/data";
import { EmptyState, PageHeader } from "@/components/ui/panel";
import { AgentCard } from "@/components/ui/agent-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { SkeletonGrid } from "@/components/ui/skeleton";
import type { Agent } from "@/lib/types";

/* ── favorites view ───────────────────────────────────────
   Starred agents live in usePrefs().favorites (localStorage);
   agents are hydrated from GET /api/agents and filtered here. */

const emptySubscribe = () => () => {};
function useMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

export function FavoritesView() {
  const mounted = useMounted();
  const favorites = usePrefs((s) => s.favorites);
  const toggleFavorite = usePrefs((s) => s.toggleFavorite);
  const { data, loading } = useApi<{ agents: Agent[] }>("/api/agents");

  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const favIds = useMemo(() => (mounted ? favorites : []), [mounted, favorites]);

  /* preserve star order (newest star first) */
  const starred = useMemo(() => {
    const byId = new Map((data?.agents ?? []).map((a) => [a.id, a]));
    return favIds.map((id) => byId.get(id)).filter((a): a is Agent => !!a);
  }, [data, favIds]);

  const clearAll = () => {
    if (clearing) return;
    setClearing(true);
    for (const id of [...favorites]) toggleFavorite(id);
    setClearing(false);
    setConfirmClear(false);
  };

  const showSkeleton = !mounted || (favIds.length > 0 && loading && !data);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Collection"
        title="Favorites"
        description="Agents you starred across explore, marketplace and agent pages — kept locally on this device."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={favIds.length > 0 ? "accent" : "neutral"} dot={favIds.length > 0}>
              {favIds.length} starred
            </Badge>
            <Button
              variant="danger"
              size="sm"
              icon={<HeartOff className="size-3.5" />}
              onClick={() => setConfirmClear(true)}
              disabled={favIds.length === 0}
            >
              Clear all
            </Button>
          </div>
        }
      />

      {showSkeleton ? (
        <SkeletonGrid count={4} />
      ) : favIds.length === 0 ? (
        <EmptyState
          icon={<Star className="size-8" />}
          title="Nothing starred yet"
          description="Star agents you want to keep an eye on and they will gather here — perfect for tracking drops and price moves."
          action={
            <Button href="/explore" variant="primary" icon={<Compass className="size-4" />}>
              Explore agents
            </Button>
          }
        />
      ) : starred.length === 0 ? (
        <EmptyState
          icon={<HeartOff className="size-8" />}
          title="Starred agents not found"
          description="These agents are no longer on the network — they may have been delisted or burned. Clear them and star something new."
          action={
            <Button href="/explore" variant="outline">
              Explore agents
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {starred.map((agent) => (
            <div key={agent.id} className="space-y-2.5">
              <AgentCard agent={agent} priceEth={agent.lastSaleEth} />
              <Button
                variant="ghost"
                size="sm"
                full
                icon={<Heart className="size-3.5 fill-current" />}
                onClick={() => toggleFavorite(agent.id)}
                aria-label={`Remove ${agent.name} from favorites`}
              >
                Unstar
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* clear-all confirmation */}
      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        eyebrow="Favorites"
        title="Clear all starred agents?"
      >
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-muted">
            This removes all <span className="font-medium text-ink">{favorites.length}</span> stars from this device. The
            agents themselves are untouched — you can re-star any of them from their pages.
          </p>
          <div className="flex gap-3">
            <Button variant="secondary" full onClick={() => setConfirmClear(false)}>
              Keep my stars
            </Button>
            <Button variant="danger" full icon={<HeartOff className="size-4" />} onClick={clearAll} disabled={clearing}>
              {clearing ? "Clearing…" : "Clear all"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
