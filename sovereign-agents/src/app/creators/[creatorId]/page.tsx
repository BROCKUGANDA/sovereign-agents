import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db, getCreator, creatorStats } from "@/lib/db";
import { CATEGORIES } from "@/lib/catalog";
import { formatDate, formatNumber } from "@/lib/format";
import { TimeAgo } from "@/components/ui/time";
import { Panel, Stat, SectionHeading } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { StatusPill } from "@/components/ui/badge";
import { AddressChip, EthPrice, Identicon } from "@/components/ui/address";
import { AgentCard, ActivityRow } from "@/components/ui/agent-card";
import { AgentPortrait } from "@/components/ui/portrait";
import { FollowButton } from "@/components/discovery/follow-button";
import { Reveal } from "@/components/discovery/reveal";

export const instant = false;

type Params = Promise<{ creatorId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { creatorId } = await params;
  const creator = getCreator(creatorId);
  if (!creator) return { title: "Creator not found — Sovereign Agents" };
  return {
    title: `${creator.name} (@${creator.handle}) — Sovereign Agents`,
    description: creator.bio,
  };
}

export default async function CreatorPage({ params }: { params: Params }) {
  const { creatorId } = await params;
  const creator = getCreator(creatorId);
  if (!creator) notFound();

  const stats = creatorStats(creator.id);
  const agents = db.agents
    .filter((a) => a.creatorId === creator.id && a.status !== "draft")
    .sort((a, b) => b.views - a.views);

  const agentIds = new Set(agents.map((a) => a.id));
  const collections = db.collections.filter((c) => c.creatorId === creator.id);
  const activity = db.activity
    .filter((a) => a.agentId && agentIds.has(a.agentId))
    .sort((a, b) => +new Date(b.at) - +new Date(a.at))
    .slice(0, 10);

  const listingOf = (agentId: string) =>
    db.listings.find((l) => l.agentId === agentId && l.status === "active");

  const hue = creator.hue;

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      {/* ── hero ── */}
      <Reveal>
        <Panel className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px"
            style={{ background: `linear-gradient(90deg, transparent, hsl(${hue} 80% 60% / 0.7), transparent)` }}
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full opacity-[0.12] blur-3xl"
            style={{ background: `hsl(${hue} 80% 60%)` }}
            aria-hidden
          />
          <div className="flex flex-col gap-8 p-6 md:p-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-col gap-5 sm:flex-row sm:items-center">
              <Identicon seed={creator.address} size={64} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-3xl font-semibold tracking-tight text-ink md:text-4xl">
                    {creator.name}
                  </h1>
                  {creator.verified && <Badge tone="accent">verified</Badge>}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-faint">
                  <span className="text-muted">@{creator.handle}</span>
                  <span>joined {formatDate(creator.joinedAt)} · <TimeAgo at={creator.joinedAt} /></span>
                </div>
                <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">{creator.bio}</p>
                <div className="mt-4">
                  <AddressChip address={creator.address} />
                </div>
              </div>
            </div>
            <FollowButton creatorName={creator.name} followers={creator.followers} className="shrink-0" />
          </div>
        </Panel>
      </Reveal>

      {/* ── stats ── */}
      <Reveal delay={0.08} className="mt-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <Stat label="Agents" value={formatNumber(stats.agents)} sub={`${stats.minted} minted`} />
          <Stat label="Sales" value={formatNumber(stats.sales)} sub="secondary market" />
          <Stat label="Volume" value={`${stats.volumeEth.toLocaleString("en-US", { maximumFractionDigits: 1 })} ETH`} sub="settled on-chain" />
          <Stat label="Royalties" value={`${stats.royaltiesEth.toLocaleString("en-US", { maximumFractionDigits: 1 })} ETH`} sub="license + ERC-2981" />
          <Stat label="Collections" value={formatNumber(collections.length)} sub="curated worlds" />
        </div>
      </Reveal>

      {/* ── agents ── */}
      <section className="mt-16">
        <Reveal>
          <SectionHeading
            eyebrow="Body of work"
            title="Agents forged by this hand"
            description="Every identity carrying this creator's signature, ranked by attention. Prices reflect live exchange listings."
          />
        </Reveal>
        {agents.length ? (
          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {agents.map((a, i) => {
              const l = listingOf(a.id);
              const priceEth = l
                ? l.type === "auction"
                  ? l.topOfferEth ?? l.priceEth
                  : l.priceEth
                : undefined;
              const collection = db.collections.find((c) => c.id === a.collectionId);
              const categoryLabel = CATEGORIES.find((c) => c.id === a.category)?.label ?? a.category;
              return (
                <Reveal key={a.id} delay={i * 0.04}>
                  <AgentCard
                    agent={a}
                    creatorName={collection?.name ?? categoryLabel}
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
              <div className="micro text-accent">quiet forge</div>
              <p className="mt-3 text-sm text-muted">
                No minted identities yet — the first specimen is still in the fire.
              </p>
            </Panel>
          </div>
        )}
      </section>

      {/* ── collections + activity ── */}
      <section className="mt-16 grid gap-6 lg:grid-cols-5">
        <Reveal className="lg:col-span-3">
          <Panel className="h-full p-5">
            <div className="mb-4 flex items-center justify-between">
              <span className="micro micro-bright">curated worlds</span>
              <span className="micro !text-[9px] text-faint">{collections.length} collections</span>
            </div>
            {collections.length ? (
              <div className="space-y-2">
                {collections.map((c) => {
                  const items = db.agents.filter((a) => a.collectionId === c.id).length;
                  return (
                    <Link
                      key={c.id}
                      href={`/collections/${c.id}`}
                      className="group flex items-center gap-4 rounded-xl border border-transparent px-3 py-3 transition-colors hover:border-line hover:bg-raised/30"
                    >
                      <div className="relative h-16 w-28 shrink-0 overflow-hidden rounded-lg border border-line bg-void/60">
                        <AgentPortrait
                          form={c.bannerForm}
                          seed={c.id}
                          className="size-full transition-transform duration-700 group-hover:scale-110"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-ink transition-colors group-hover:text-accent">
                            {c.name}
                          </span>
                          {c.verified && <Badge tone="accent">verified</Badge>}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-faint">{c.description}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-xs text-muted">
                          <span className="font-mono">{items}</span> items
                        </div>
                        <div className="mt-0.5 flex items-center justify-end gap-1.5">
                          <span className="micro !text-[8px] text-faint">floor</span>
                          <EthPrice eth={c.floorEth} size="sm" />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-faint">No collections yet.</p>
            )}
          </Panel>
        </Reveal>

        <Reveal delay={0.08} className="lg:col-span-2">
          <Panel className="flex h-full flex-col p-5">
            <div className="mb-4 flex items-center justify-between">
              <span className="micro micro-bright">recent signal</span>
              <span className="micro !text-[9px] text-faint">their agents</span>
            </div>
            {activity.length ? (
              <div className="max-h-96 space-y-1 overflow-y-auto pr-1">
                {activity.map((ev) => {
                  const agent = ev.agentId ? db.agents.find((a) => a.id === ev.agentId) : undefined;
                  return <ActivityRow key={ev.id} event={ev} agentName={agent?.name} />;
                })}
              </div>
            ) : (
              <p className="py-8 text-center text-sm text-faint">No activity around their agents yet.</p>
            )}
          </Panel>
        </Reveal>
      </section>

      {/* ── presence strip ── */}
      <Reveal delay={0.1} className="mt-6">
        <Panel className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-3">
            <StatusPill status={creator.verified ? "connected" : "available"} />
            <span className="text-sm text-muted">
              {creator.verified
                ? "Identity verified against the sovereign registry — signature and provenance chain intact."
                : "Unverified studio — verification pending review of provenance history."}
            </span>
          </div>
          <Link
            href="/agents"
            className="text-sm text-muted transition-colors hover:text-accent"
          >
            See all agents in the index →
          </Link>
        </Panel>
      </Reveal>
    </div>
  );
}
