"use client";

import Link from "next/link";
import { Layers, ShieldCheck } from "lucide-react";
import { useWallet } from "@/stores/wallet";
import { seedCollections, seedCreators } from "@/lib/seed";
import { formatNumber } from "@/lib/format";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, SectionHeading, Skeleton, EmptyState } from "@/components/ui/panel";
import { AgentPortrait } from "@/components/ui/portrait";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EthPrice } from "@/components/ui/address";
import type { Agent, Collection } from "@/lib/types";

const ALL_COLLECTIONS: Collection[] = seedCollections();
const CREATOR_NAMES = new Map(seedCreators().map((c) => [c.id, c.name]));

function CollectionCard({ collection, ownedCount }: { collection: Collection; ownedCount: number }) {
  return (
    <Link href={`/collections/${collection.id}`} className="panel panel-hover group block overflow-hidden">
      <div className="relative h-36 overflow-hidden border-b border-line bg-void/60">
        <AgentPortrait
          form={collection.bannerForm}
          seed={collection.id}
          className="size-full transition-transform duration-700 group-hover:scale-[1.08]"
        />
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-obsidian/95 to-transparent" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {collection.verified && (
            <Badge tone="cyan">
              <ShieldCheck className="size-3" />
              verified
            </Badge>
          )}
          {ownedCount > 0 && <Badge tone="accent">{ownedCount} yours</Badge>}
        </div>
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate font-display text-[17px] font-semibold tracking-tight text-ink">{collection.name}</h3>
            <p className="mt-0.5 truncate text-xs text-muted">{CREATOR_NAMES.get(collection.creatorId) ?? "unknown creator"}</p>
          </div>
          <span className="shrink-0 rounded-md border border-line bg-raised/50 px-1.5 py-0.5 font-mono text-[10px] text-faint">
            {collection.agentIds.length} items
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <div className="micro">Floor</div>
            <EthPrice eth={collection.floorEth} size="sm" className="mt-1" />
          </div>
          <div>
            <div className="micro">Volume</div>
            <div className="mt-1 text-sm font-medium text-ink">{formatNumber(collection.volumeEth)} <span className="text-[0.72em] text-accent">ETH</span></div>
          </div>
        </div>
      </div>
    </Link>
  );
}

export function CollectionsView() {
  const address = useWallet((s) => s.address);
  const owner = address ?? "";
  const { data, loading } = useApi<{ agents: Agent[] }>(owner ? `/api/agents?owner=${encodeURIComponent(owner)}` : null);

  const owned = (data?.agents ?? []).filter((a) => a.status !== "draft");
  const ownedByCollection = new Map<string, number>();
  for (const a of owned) {
    if (a.collectionId) ownedByCollection.set(a.collectionId, (ownedByCollection.get(a.collectionId) ?? 0) + 1);
  }
  const portfolioCollections = ALL_COLLECTIONS.filter((c) => ownedByCollection.has(c.id));

  return (
    <div className="space-y-12">
      <PageHeader
        eyebrow="Curated worlds"
        title="Collections"
        description="Curated agent cohorts with shared provenance. Track the collections you already hold and discover the rest of the network."
        actions={
          <Button href="/collections" variant="secondary" icon={<Layers className="size-4" />}>
            Browse all collections
          </Button>
        }
      />

      <section className="space-y-5">
        <SectionHeading eyebrow="Holdings" title="In your portfolio" className="max-w-xl" />
        {loading && !data ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-[280px]" />
            ))}
          </div>
        ) : portfolioCollections.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {portfolioCollections.map((c) => (
              <CollectionCard key={c.id} collection={c} ownedCount={ownedByCollection.get(c.id) ?? 0} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Layers className="size-8" />}
            title="No collection exposure yet"
            description="Agents you acquire on the exchange will surface their collections here, with floor and volume tracking."
            action={<Button href="/marketplace" variant="primary" size="sm">Visit the exchange</Button>}
          />
        )}
      </section>

      <section className="space-y-5">
        <SectionHeading eyebrow="Network" title="All collections" description="Every curated cohort on the platform." className="max-w-xl" />
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {ALL_COLLECTIONS.map((c) => (
            <CollectionCard key={c.id} collection={c} ownedCount={ownedByCollection.get(c.id) ?? 0} />
          ))}
        </div>
      </section>
    </div>
  );
}
