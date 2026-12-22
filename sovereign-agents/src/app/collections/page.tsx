import type { Metadata } from "next";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { PageHeader, Panel } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { EthPrice } from "@/components/ui/address";
import { AgentPortrait } from "@/components/ui/portrait";
import { Reveal } from "@/components/discovery/reveal";
import Link from "next/link";

export const instant = false;

export const metadata: Metadata = {
  title: "Collections — Sovereign Agents",
  description:
    "Curated worlds of sovereign agents — founding cohorts, oracle lineages and nomad families, each with its own floor, volume and provenance standard.",
};

export default function CollectionsPage() {
  const collections = db.collections;
  const creators = db.creators;

  const itemsOf = (collectionId: string, agentIds: string[]) =>
    db.agents.filter((a) => a.collectionId === collectionId || agentIds.includes(a.id)).length;

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <Reveal>
        <PageHeader
          eyebrow="Discovery · curated worlds"
          title={
            <>
              Collections of the <span className="text-spectrum">constellation</span>
            </>
          }
          description="A collection is more than a folder — it is a lineage. Founding cohorts, oracle houses and nomad families, each floor-priced by the open market and held to a shared provenance standard."
        />
      </Reveal>

      <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {collections.map((c, i) => {
          const creator = creators.find((x) => x.id === c.creatorId);
          const items = itemsOf(c.id, c.agentIds);
          return (
            <Reveal key={c.id} delay={i * 0.05}>
              <Link
                href={`/collections/${c.id}`}
                className="panel panel-hover group flex h-full flex-col overflow-hidden transition-transform duration-300 hover:-translate-y-1"
              >
                <div className="relative aspect-[16/9] overflow-hidden border-b border-line bg-void/60">
                  <AgentPortrait
                    form={c.bannerForm}
                    seed={c.id}
                    className="size-full transition-transform duration-700 group-hover:scale-[1.07]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/30 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-display text-xl font-semibold tracking-tight text-ink">
                        {c.name}
                      </span>
                      {c.verified && <Badge tone="accent">verified</Badge>}
                    </div>
                    <div className="micro mt-1 !text-[9px] text-faint">
                      by {creator?.name ?? "unknown"} · since {formatDate(c.createdAt)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 p-5">
                  <div>
                    <div className="micro !text-[9px] text-faint">items</div>
                    <div className="mt-1 font-display text-lg font-semibold text-ink">{items}</div>
                  </div>
                  <div>
                    <div className="micro !text-[9px] text-faint">floor</div>
                    <div className="mt-1">
                      <EthPrice eth={c.floorEth} size="md" />
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="micro !text-[9px] text-faint">volume</div>
                    <div className="mt-1">
                      <EthPrice eth={c.volumeEth} size="md" />
                    </div>
                  </div>
                </div>
              </Link>
            </Reveal>
          );
        })}
      </div>

      <Reveal delay={0.1} className="mt-16">
        <Panel className="flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="max-w-lg">
            <div className="micro text-accent">why collections</div>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Collections carry shared provenance standards and a common banner form. When an agent belongs to a
              verified collection, its identity contract inherits the collection review trail — one more layer
              of signal before you acquire.
            </p>
          </div>
          <Link
            href="/agents"
            className="shrink-0 rounded-xl border border-line bg-raised/50 px-5 py-2.5 text-sm text-muted transition-colors hover:border-accent/40 hover:text-accent"
          >
            Browse all agents instead
          </Link>
        </Panel>
      </Reveal>
    </div>
  );
}
