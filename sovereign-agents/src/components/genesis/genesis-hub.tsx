"use client";

import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel } from "@/components/ui/panel";
import { ShimmerBar } from "@/components/ui/loading-states";
import { InlineErrorState } from "@/components/ui/error-state";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AgentPortrait } from "@/components/ui/portrait";
import { GENESIS_TIERS, identityGlyph, tierForAgent } from "@/lib/genesis";
import type { Agent } from "@/lib/types";
import { AttributionNote, TierBadge, TierEmblem } from "./genesis-ui";

export interface GenesisOverview {
  agents: (Agent & { genesisTier: string })[];
  distribution: { id: string; name: string; rarity: string; count: number; maxSupply: number; color: string }[];
  recent: { agentId: string; agentName: string; tier: string; at: string }[];
}

export function GenesisHub() {
  const data = useApi<GenesisOverview>("/api/genesis");

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Genesis Protocol"
        title={
          <span>
            Every agent begins with an <span className="text-spectrum">origin</span>
          </span>
        }
        description="Minting is the beginning of an agent's digital existence: a documented origin, a verifiable ownership record, a distinctive visual manifestation, a genesis tier and a permanent Agent Passport."
        actions={
          <>
            <Button variant="primary" href="/create" icon={<Sparkles className="size-4" />}>
              Forge an agent
            </Button>
            <Button variant="secondary" href="/genesis/rarity">
              Rarity methodology
            </Button>
          </>
        }
      />

      {/* tier ladder */}
      <section aria-label="Genesis tiers" className="mt-12">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">The five genesis tiers</h2>
        <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {GENESIS_TIERS.map((tier) => {
            const dist = data.data?.distribution.find((d) => d.id === tier.id);
            return (
              <Panel key={tier.id} hover className="flex flex-col p-5">
                <div className="flex items-center justify-between gap-2">
                  <TierEmblem tier={tier} size={46} />
                  <div className="text-right">
                    <div className="micro text-faint">minted</div>
                    <div className="font-mono text-lg font-semibold text-ink">{dist?.count ?? 0}<span className="text-xs text-faint">{tier.maxSupply > 0 ? ` / ${tier.maxSupply}` : " / open"}</span></div>
                  </div>
                </div>
                <h3 className="mt-4 font-display text-xl font-semibold tracking-tight text-ink">{tier.name}</h3>
                <div className="mt-1"><TierBadge tier={tier} /></div>
                <p className="mt-3 text-sm leading-relaxed text-muted">{tier.description}</p>
                <ul className="mt-4 space-y-1.5">
                  {tier.vfx.map((v) => (
                    <li key={v} className="flex items-center gap-2 text-xs text-muted">
                      <span className="size-1.5 rounded-full" style={{ backgroundColor: tier.accent }} aria-hidden="true" />
                      {v}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 font-mono text-[10px] text-faint">
                  reveal {tier.revealMs / 1000}s · max supply {tier.maxSupply > 0 ? tier.maxSupply : "open"}
                </div>
              </Panel>
            );
          })}
          <Panel className="flex flex-col justify-between p-5">
            <div>
              <MicroLabel className="text-accent">Rarity ≠ capability</MicroLabel>
              <h3 className="mt-2 font-display text-xl font-semibold tracking-tight text-ink">Two separate scales</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Genesis rarity is about how an agent was created and how scarce its collection is.
                Competitive standing is earned only in the Arena through independently evaluated simulations.
              </p>
            </div>
            <AttributionNote />
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" href="/genesis/rarity">Rarity rules</Button>
              <Button variant="ghost" size="sm" href="/arena/leaderboards">Arena ranks</Button>
            </div>
          </Panel>
        </div>
      </section>

      {/* recently manifested */}
      <section aria-label="Recently manifested agents" className="mt-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <MicroLabel className="text-accent">Manifestation log</MicroLabel>
            <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-ink">Recently manifested</h2>
          </div>
          <Link href="/genesis/history" className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline">
            Full genesis history <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {data.error && !data.data ? (
            <InlineErrorState className="sm:col-span-2 xl:col-span-4" title="Genesis records are out of reach" detail={data.error} onRetry={data.refetch} />
          ) : data.loading
            ? Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="overflow-hidden rounded-2xl border border-line bg-obsidian/60">
                  <ShimmerBar className="aspect-[5/4] w-full rounded-none border-0" tone={i % 2 ? "gold" : "accent"} />
                  <div className="space-y-2.5 p-4">
                    <ShimmerBar className="h-4 w-2/3" />
                    <ShimmerBar className="h-3 w-1/2" tone="plain" />
                    <div className="flex justify-between pt-1">
                      <ShimmerBar className="h-4 w-16 rounded-full" tone="plain" />
                      <ShimmerBar className="h-4 w-20" tone="plain" />
                    </div>
                  </div>
                </div>
              ))
            : (data.data?.agents ?? [])
                .slice(0, 8)
                .map((agent) => {
                  const tier = tierForAgent(agent);
                  const glyph = identityGlyph(agent.id, tier, 40);
                  return (
                    <Panel key={agent.id} hover className="overflow-hidden p-0">
                      <div className="relative aspect-[5/4] overflow-hidden border-b border-line bg-void/60">
                        <AgentPortrait form={agent.form} seed={agent.id} className="size-full transition-transform duration-700 hover:scale-[1.06]" />
                        <div className="absolute left-3 top-3"><TierBadge tier={tier} /></div>
                        <div className="absolute right-3 top-3" dangerouslySetInnerHTML={{ __html: glyph }} aria-hidden="true" />
                        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-obsidian/90 to-transparent" />
                      </div>
                      <div className="p-4">
                        <Link href={`/agents/${agent.id}`} className="block truncate font-display text-[17px] font-semibold tracking-tight text-ink hover:text-accent">
                          {agent.name}
                        </Link>
                        <p className="mt-0.5 truncate text-xs text-muted">{agent.tagline}</p>
                        <div className="mt-3 flex items-center justify-between gap-2">
                          <Badge tone="outline">{agent.status}</Badge>
                          <Link href={`/genesis/reveal/${agent.id}`} className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
                            Replay reveal <ArrowRight className="size-3" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </Panel>
                  );
                })}
          {!data.loading && (data.data?.agents ?? []).length === 0 && (
            <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-10 text-center text-sm text-muted sm:col-span-2 xl:col-span-4">
              No agents have manifested yet.
            </div>
          )}
        </div>
      </section>

      {/* routes */}
      <section aria-label="Genesis modules" className="mt-14 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { href: "/genesis/rarity", title: "Rarity", desc: "Tier definitions, supply rules and the rarity methodology." },
          { href: "/genesis/collections", title: "Collections", desc: "Genesis supply by collection." },
          { href: "/genesis/history", title: "History", price: true, desc: "Every mint event in chronological order." },
          { href: "/genesis/create", title: "Create", desc: "Start a new genesis in the Identity Forge." },
        ].map((r) => (
          <Link key={r.href} href={r.href} className="group rounded-2xl border border-line bg-obsidian/40 p-5 transition-colors hover:border-accent/40">
            <div className="font-display text-[16px] font-semibold text-ink group-hover:text-accent">{r.title}</div>
            <div className="mt-1 text-xs text-muted">{r.desc}</div>
          </Link>
        ))}
      </section>
    </div>
  );
}
