import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db, getAgent, getActivity, getQuestions, getReviews, getVersions } from "@/lib/db";
import { CATEGORIES } from "@/lib/catalog";
import { formatDate, formatNumber } from "@/lib/format";
import { Panel } from "@/components/ui/panel";
import { Badge, StatusPill } from "@/components/ui/badge";
import { AddressChip, EthPrice, Identicon } from "@/components/ui/address";
import { ChainBadge, TxHashChip } from "@/components/ui/chain";
import { AgentAvatar3D } from "@/components/three/agent-avatar-3d";
import { CapabilityRadar } from "@/components/ui/agent-card";
import { AgentActions, type ActionListing } from "@/components/discovery/agent-actions";
import { AgentTabs, type TabDeployment, type TabLicense } from "@/components/discovery/agent-tabs";
import { AgentSocial } from "@/components/discovery/agent-social";
import { SimilarAgents } from "@/components/discovery/similar-agents";
import { TraitBars } from "@/components/discovery/trait-bars";
import { CapabilitiesGrid } from "@/components/discovery/capabilities-grid";
import { Reveal } from "@/components/discovery/reveal";
import { agentReputation } from "@/lib/reputation";
import { ReputationCard } from "@/components/reputation/reputation-card";

export const dynamic = "force-dynamic";


type Params = Promise<{ agentId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) return { title: "Agent not found" };
  return {
    title: `${agent.name}`,
    description: `${agent.tagline}. ${agent.description}`.slice(0, 180),
  };
}

/* split a single-paragraph description into two readable paragraphs */
function splitDescription(text: string): string[] {
  const t = text.trim();
  if (!t) return [];
  const sentences = t.split(/(?<=[.!?])\s+/);
  if (sentences.length <= 2) return [t];
  const mid = Math.ceil(sentences.length / 2);
  return [sentences.slice(0, mid).join(" "), sentences.slice(mid).join(" ")];
}

export default async function AgentDetailPage({ params }: { params: Params }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) notFound();

  const creator = db.creators.find((c) => c.id === agent.creatorId);
  const collection = db.collections.find((c) => c.id === agent.collectionId);
  const rawListing = db.listings.find((l) => l.agentId === agent.id && l.status === "active") ?? null;
  const listing: ActionListing | null = rawListing
    ? {
        id: rawListing.id,
        type: rawListing.type,
        priceEth: rawListing.priceEth,
        topOfferEth: rawListing.topOfferEth,
        endsAt: rawListing.endsAt,
        seller: rawListing.seller,
        offerCount: rawListing.offers.filter((o) => o.status === "active").length,
        auctionId: rawListing.auctionId,
        order: rawListing.order,
      }
    : null;

  const deployments = db.deployments.filter((d) => d.agentId === agent.id);
  const tabDeployments: TabDeployment[] = deployments.map((d) => {
    const platform = db.platforms.find((p) => p.id === d.platformId);
    return {
      id: d.id,
      platformName: platform?.name ?? d.platformId,
      region: d.region,
      land: d.land,
      status: d.status,
      syncStatus: d.syncStatus,
      deployedAt: d.deployedAt,
      lastSyncAt: d.lastSyncAt,
      checks: d.checks.map((c) => ({ name: c.name, state: c.state })),
    };
  });

  const licenses = db.licenses.filter((l) => l.agentId === agent.id);
  const tabLicenses: TabLicense[] = licenses.map((l) => ({
    id: l.id,
    licensee: l.licensee,
    type: l.type,
    scope: l.scope,
    issuedAt: l.issuedAt,
    expiresAt: l.expiresAt,
    status: l.status,
    revenueEth: l.revenueEth,
  }));

  const activity = getActivity(20, agent.id);
  const reviews = getReviews(agent.id);
  const questions = getQuestions(agent.id);
  const versions = getVersions(agent.id);
  const paragraphs = splitDescription(agent.description);
  const categoryLabel = CATEGORIES.find((c) => c.id === agent.category)?.label ?? agent.category;

  const liveDep = deployments.find((d) => d.status === "live");
  const livePlatform = liveDep ? db.platforms.find((p) => p.id === liveDep.platformId) : undefined;
  const liveOn = liveDep && livePlatform ? { platform: livePlatform.name, region: liveDep.region } : null;
  const reputation = agentReputation(agent);

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      {/* breadcrumb */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <nav className="flex items-center gap-2 text-xs text-faint" aria-label="Breadcrumb">
          <Link href="/explore" className="transition-colors hover:text-accent">
            explore
          </Link>
          <span aria-hidden>/</span>
          <Link href={`/agents?category=${agent.category}`} className="transition-colors hover:text-accent">
            {categoryLabel.toLowerCase()}
          </Link>
          <span aria-hidden>/</span>
          <span className="text-muted">{agent.name.toLowerCase()}</span>
        </nav>
        <div className="micro !text-[9px] text-faint">
          id {agent.id} · v{agent.version} · forged {formatDate(agent.createdAt)}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr]">
        {/* ══ LEFT — specimen + analytics ══ */}
        <div className="space-y-6">
          <Reveal>
            <Panel className="relative overflow-hidden">
              {/* corner brackets */}
              <span className="pointer-events-none absolute left-3 top-3 z-10 size-5 border-l-2 border-t-2 border-accent/50" aria-hidden />
              <span className="pointer-events-none absolute right-3 top-3 z-10 size-5 border-r-2 border-t-2 border-accent/50" aria-hidden />
              <span className="pointer-events-none absolute bottom-3 left-3 z-10 size-5 border-b-2 border-l-2 border-accent/50" aria-hidden />
              <span className="pointer-events-none absolute bottom-3 right-3 z-10 size-5 border-b-2 border-r-2 border-accent/50" aria-hidden />

              <div className="flex items-center justify-between border-b border-line px-5 py-3">
                <span className="micro text-accent">specimen viewer · {agent.form.type}-class</span>
                <span className="micro !text-[9px] text-faint">drag to orbit · scroll to zoom</span>
              </div>
              <div className="relative">
                <div className="grid-bg pointer-events-none absolute inset-0 opacity-30" aria-hidden />
                <AgentAvatar3D form={agent.form} interactive showFloor className="h-[420px] w-full" />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
                <span className="micro !text-[9px] text-faint">
                  runtime · {agent.runtime.provider === "unbound" ? "unbound" : `${agent.runtime.provider} / ${agent.runtime.model}`}
                </span>
                <div className="flex items-center gap-2">
                  {agent.runtime.endpoint && (
                    <span className="micro !text-[9px] text-faint">{agent.runtime.endpoint}</span>
                  )}
                  <StatusPill status={agent.runtime.status} />
                </div>
              </div>
            </Panel>
          </Reveal>

          {/* operating profile: radar + trait bars */}
          <Reveal delay={0.06}>
            <Panel className="p-6">
              <div className="micro mb-6 text-faint">operating profile · live scoring</div>
              <div className="grid items-center gap-8 md:grid-cols-[220px_1fr]">
                <div className="mx-auto w-full max-w-[220px]">
                  <CapabilityRadar stats={agent.stats} />
                  <div className="micro mt-3 text-center !text-[9px] text-faint">five-axis performance scan</div>
                </div>
                <div>
                  <div className="micro mb-5 text-faint">temperament</div>
                  {agent.traits.length ? (
                    <TraitBars items={agent.traits} />
                  ) : (
                    <p className="text-sm text-faint">No temperament recorded for this specimen.</p>
                  )}
                </div>
              </div>
            </Panel>
          </Reveal>

          {/* capability matrix */}
          {agent.capabilities.length > 0 && (
            <Reveal delay={0.1}>
              <Panel className="p-6">
                <div className="micro mb-5 text-faint">
                  capability matrix · {agent.capabilities.length} active
                </div>
                <CapabilitiesGrid ids={agent.capabilities} />
              </Panel>
            </Reveal>
          )}
        </div>

        {/* ══ RIGHT — identity plate ══ */}
        <div className="space-y-6">
          <Reveal delay={0.04}>
            <Panel className="relative overflow-hidden p-6 md:p-7">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" aria-hidden />
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={agent.rarity} />
                <StatusPill status={agent.status} />
                <ChainBadge chainId={agent.chainId} />
                <Link href={`/agents/${agent.id}/passport`} className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-[11px] font-medium text-accent transition-colors hover:border-accent/70">
                  Agent Passport
                </Link>
                {collection && (
                  <Link href={`/collections/${collection.id}`}>
                    <Badge tone="violet">{collection.name}</Badge>
                  </Link>
                )}
              </div>

              <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-ink md:text-[44px] md:leading-[1.05]">
                {agent.name}
              </h1>
              <p className="mt-2.5 text-lg leading-snug text-muted">{agent.tagline}</p>

              {creator && (
                <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-line pt-5">
                  <Link href={`/creators/${creator.id}`} className="group flex min-w-0 items-center gap-3">
                    <Identicon seed={creator.address} size={38} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink transition-colors group-hover:text-accent">
                          {creator.name}
                        </span>
                        {creator.verified && <Badge tone="accent">verified</Badge>}
                      </span>
                      <span className="mt-0.5 block text-xs text-faint">
                        @{creator.handle} · {formatNumber(creator.followers)} followers
                      </span>
                    </span>
                  </Link>
                  <AddressChip address={creator.address} className="ml-auto" />
                </div>
              )}

              <div className="mt-6 space-y-4 text-[15px] leading-relaxed text-muted">
                {paragraphs.length ? (
                  paragraphs.map((p, i) => <p key={i}>{p}</p>)
                ) : (
                  <p>{agent.tagline}.</p>
                )}
              </div>

              <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-5 text-xs text-faint">
                <span>discipline · <span className="text-muted">{categoryLabel}</span></span>
                <span>availability · <span className="text-muted">{agent.availability}</span></span>
                <span>languages · <span className="text-muted">{agent.languages.join(", ")}</span></span>
              </div>
            </Panel>
          </Reveal>

          {/* signal stats */}
          <Reveal delay={0.08}>
            <Panel className="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
              {[
                { label: "views", value: formatNumber(agent.views) },
                { label: "favorites", value: formatNumber(agent.favorites) },
                { label: "version", value: agent.version },
                { label: "royalty", value: `${agent.royaltyBps / 100}%` },
              ].map((s, i) => (
                <div key={s.label} className={i % 2 === 1 ? "border-t border-line p-5 sm:border-t-0" : "p-5"}>
                  <div className="micro !text-[9px] text-faint">{s.label}</div>
                  <div className="mt-1.5 font-display text-xl font-semibold tracking-tight text-ink">{s.value}</div>
                </div>
              ))}
            </Panel>
          </Reveal>

          {/* action bar */}
          <Reveal delay={0.1}>
            <AgentActions agent={agent} listing={listing} liveOn={liveOn} />
          </Reveal>

          <Reveal delay={0.115}>
            <ReputationCard reputation={reputation} compact />
          </Reveal>

          {/* social bar: share / copy / report + recently-viewed tracking */}
          <Reveal delay={0.11}>
            <AgentSocial agent={agent} />
          </Reveal>

          {/* mint record */}
          {agent.tokenId && (
            <Reveal delay={0.12}>
              <Panel className="p-6">
                <div className="micro mb-5 text-faint">mint record · sovereign identity contract</div>
                <dl className="space-y-4 text-sm">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Token</dt>
                    <dd className="font-mono text-ink">
                      ERC-721 #{agent.tokenId}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Contract</dt>
                    <dd>
                      <TxHashChip hash={agent.contract} />
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Minted</dt>
                    <dd className="text-ink">{agent.mintedAt ? formatDate(agent.mintedAt) : "—"}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Chain</dt>
                    <dd>
                      <ChainBadge chainId={agent.chainId} short={false} />
                    </dd>
                  </div>
                  {agent.lastSaleEth !== undefined && (
                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-muted">Last sale</dt>
                      <dd>
                        <EthPrice eth={agent.lastSaleEth} size="sm" usd />
                      </dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-4 border-t border-line pt-4">
                    <dt className="text-muted">Current holder</dt>
                    <dd>
                      <AddressChip address={agent.owner} />
                    </dd>
                  </div>
                </dl>
              </Panel>
            </Reveal>
          )}
        </div>
      </div>

      {/* ══ FULL WIDTH — deep record tabs ══ */}
      <section className="mt-16">
        <Reveal>
          <div className="mb-8">
            <div className="micro text-accent">deep record</div>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              Everything {agent.name} has ever done
            </h2>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
              On-chain provenance, platform activity, metaverse deployments, licensing history, community
              reviews, Q&amp;A and the version timeline — the full biography of a sovereign identity.
            </p>
          </div>
        </Reveal>
        <Reveal delay={0.06}>
          <AgentTabs
            provenance={agent.provenance}
            activity={activity}
            deployments={tabDeployments}
            licenses={tabLicenses}
            licenseTerms={agent.licenseTerms}
            agentId={agent.id}
            agentName={agent.name}
            agentOwner={agent.owner}
            reviews={reviews}
            questions={questions}
            versions={versions}
            royaltyLabel={`Every sale of ${agent.name} pays ${agent.royaltyBps / 100}% to ${creator?.name ?? "the creator"} under ERC-2981 — forever, on every chain, enforced by the identity contract. The terms below define what holders and licensees may do.`}
          />
        </Reveal>
      </section>

      {/* ══ similar agents — capability-space neighbours ══ */}
      <Reveal delay={0.08}>
        <SimilarAgents agent={agent} />
      </Reveal>
    </div>
  );
}
