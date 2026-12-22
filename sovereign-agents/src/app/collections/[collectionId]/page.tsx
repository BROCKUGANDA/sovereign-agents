import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db, getCollection } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { hashSeed } from "@/lib/utils";
import { Panel, Stat } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { EthPrice } from "@/components/ui/address";
import { AgentPortrait } from "@/components/ui/portrait";
import { AgentCard, ActivityRow } from "@/components/ui/agent-card";
import { Reveal } from "@/components/discovery/reveal";

export const instant = false;

type Params = Promise<{ collectionId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { collectionId } = await params;
  const collection = getCollection(collectionId);
  if (!collection) return { title: "Collection not found — Sovereign Agents" };
  return {
    title: `${collection.name} — Sovereign Agents`,
    description: collection.description,
  };
}

/* deterministic, plausible 24h delta derived from the collection id */
function delta24h(id: string): string {
  const d = ((hashSeed(id) % 900) - 250) / 100;
  return `${d >= 0 ? "+" : ""}${d.toFixed(1)}%`;
}

export default async function CollectionPage({ params }: { params: Params }) {
  const { collectionId } = await params;
  const collection = getCollection(collectionId);
  if (!collection) notFound();

  const creator = db.creators.find((c) => c.id === collection.creatorId);
  const agents = db.agents
    .filter((a) => a.collectionId === collection.id || collection.agentIds.includes(a.id))
    .filter((a) => a.status !== "draft")
    .sort((a, b) => b.views - a.views);
  const agentIds = new Set(agents.map((a) => a.id));

  const activity = db.activity
    .filter((a) => a.agentId && agentIds.has(a.agentId))
    .sort((a, b) => +new Date(b.at) - +new Date(a.at))
    .slice(0, 8);

  const licenseRevenue = db.licenses
    .filter((l) => agentIds.has(l.agentId))
    .reduce((s, l) => s + (l.revenueEth ?? 0), 0);

  const listingOf = (agentId: string) =>
    db.listings.find((l) => l.agentId === agentId && l.status === "active");

  const delta = delta24h(collection.id);

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      {/* ── banner ── */}
      <Reveal>
        <div className="relative h-[300px] overflow-hidden rounded-3xl border border-line md:h-[340px]">
          <AgentPortrait form={collection.bannerForm} seed={collection.id} className="absolute inset-0 size-full" intensity={1.15} />
          <div className="absolute inset-0 bg-gradient-to-t from-obsidian via-obsidian/55 to-obsidian/10" />
          <div className="absolute inset-x-0 bottom-0 p-6 md:p-9">
            <div className="micro text-accent">collection · {agents.length} identities</div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <h1 className="font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl">
                {collection.name}
              </h1>
              {collection.verified && <Badge tone="accent">verified</Badge>}
            </div>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">{collection.description}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-faint">
              {creator && (
                <Link href={`/creators/${creator.id}`} className="transition-colors hover:text-accent">
                  by <span className="text-muted">{creator.name}</span>
                </Link>
              )}
              <span>established {formatDate(collection.createdAt)}</span>
              <span>curated {collection.agentIds.length} founding ids</span>
            </div>
          </div>
        </div>
      </Reveal>

      {/* ── stats ── */}
      <Reveal delay={0.08} className="mt-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat label="Items" value={String(agents.length)} sub="sovereign identities" />
          <Stat label="Floor" value={<EthPrice eth={collection.floorEth} usd />} sub="lowest active ask" />
          <Stat label="Volume" value={<EthPrice eth={collection.volumeEth} usd />} sub="all-time on exchange" />
          <Stat label="24h floor" value={delta} delta={delta} sub="vs yesterday close" />
        </div>
      </Reveal>

      {/* ── agents grid ── */}
      <section className="mt-16">
        <Reveal>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="micro text-accent">the lineage</div>
              <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
                Identities in {collection.name}
              </h2>
            </div>
            <Link
              href="/agents"
              className="text-sm text-muted transition-colors hover:text-accent"
            >
              open full agent index →
            </Link>
          </div>
        </Reveal>
        {agents.length ? (
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {agents.map((a, i) => {
              const l = listingOf(a.id);
              const priceEth = l ? (l.type === "auction" ? l.topOfferEth ?? l.priceEth : l.priceEth) : undefined;
              const agentCreator = db.creators.find((c) => c.id === a.creatorId);
              return (
                <Reveal key={a.id} delay={i * 0.04}>
                  <AgentCard
                    agent={a}
                    creatorName={agentCreator?.name}
                    priceEth={priceEth}
                    listType={l?.type}
                    className="h-full"
                  />
                </Reveal>
              );
            })}
          </div>
        ) : (
          <div className="mt-10">
            <Panel className="p-10 text-center">
              <div className="micro text-accent">empty world</div>
              <p className="mt-3 text-sm text-muted">
                No identities belong to this collection yet — the first forge is being lit.
              </p>
            </Panel>
          </div>
        )}
      </section>

      {/* ── activity + royalty distribution ── */}
      <section className="mt-16 grid gap-6 lg:grid-cols-3">
        <Reveal className="lg:col-span-2">
          <Panel className="flex h-full flex-col p-5">
            <div className="mb-4 flex items-center justify-between">
              <span className="micro micro-bright">collection signal</span>
              <span className="micro !text-[9px] text-faint">latest {activity.length} events</span>
            </div>
            {activity.length ? (
              <div className="max-h-96 space-y-1 overflow-y-auto pr-1">
                {activity.map((ev) => {
                  const agent = ev.agentId ? db.agents.find((a) => a.id === ev.agentId) : undefined;
                  return <ActivityRow key={ev.id} event={ev} agentName={agent?.name} />;
                })}
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-faint">No events around this collection yet.</p>
            )}
          </Panel>
        </Reveal>

        <Reveal delay={0.08}>
          <Panel className="flex h-full flex-col p-6">
            <div className="micro text-accent">royalty distribution</div>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Every secondary sale inside this lineage pays the creator automatically — enforced by the
              identity contract, settled on-chain, forever.
            </p>
            <div className="mt-5 space-y-3 border-t border-line pt-5">
              {agents.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 text-sm">
                  <Link href={`/agents/${a.id}`} className="truncate text-ink transition-colors hover:text-accent">
                    {a.name}
                  </Link>
                  <div className="flex shrink-0 items-center gap-4">
                    <span className="font-mono text-xs text-accent">{a.royaltyBps / 100}%</span>
                    <span className="w-24 text-right">
                      {a.lastSaleEth !== undefined ? (
                        <EthPrice eth={a.lastSaleEth} size="sm" />
                      ) : (
                        <span className="text-xs text-faint">no sale yet</span>
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 border-t border-line pt-5">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-muted">License revenue to creator</span>
                <EthPrice eth={licenseRevenue} size="md" />
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-faint">
                Standard ERC-2981 — the exchange reads the royalty split directly from the identity contract at
                settlement time. No trusts, no promises, only code.
              </p>
            </div>
          </Panel>
        </Reveal>
      </section>

      {/* ── footer nav ── */}
      <Reveal delay={0.1} className="mt-6">
        <Panel className="flex flex-wrap items-center justify-between gap-4 p-5">
          <span className="text-sm text-muted">
            {collection.verified
              ? "Verified collection — provenance trail audited by the sovereign registry."
              : "Unverified collection — provenance audit still in review."}
          </span>
          <div className="flex gap-3">
            <Link
              href="/collections"
              className="rounded-xl border border-line bg-raised/50 px-4 py-2 text-sm text-muted transition-colors hover:border-cyanx/40 hover:text-cyanx"
            >
              All collections
            </Link>
            {creator && (
              <Link
                href={`/creators/${creator.id}`}
                className="rounded-xl border border-line bg-raised/50 px-4 py-2 text-sm text-muted transition-colors hover:border-accent/40 hover:text-accent"
              >
                {creator.name}
              </Link>
            )}
          </div>
        </Panel>
      </Reveal>
    </div>
  );
}
