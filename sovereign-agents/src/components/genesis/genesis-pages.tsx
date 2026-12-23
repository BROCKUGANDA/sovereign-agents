"use client";

import Link from "next/link";
import { ArrowRight, Clock, ShieldCheck } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, Skeleton } from "@/components/ui/panel";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GENESIS_TIERS } from "@/lib/genesis";
import { AttributionNote, TierBadge, TierEmblem } from "./genesis-ui";
import type { GenesisOverview } from "./genesis-hub";

export function GenesisRarity() {
  const data = useApi<GenesisOverview>("/api/genesis");
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Genesis Protocol · Rarity"
        title="Rarity methodology"
        description="Genesis rarity is a function of creation origin, collection and supply only. It is never derived from purchase price, floor price or unverified capability claims, and never contributes to competitive rank."
        actions={<Button variant="secondary" href="/genesis">← Genesis</Button>}
      />

      <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {GENESIS_TIERS.map((tier) => {
          const dist = data.data?.distribution.find((d) => d.id === tier.id);
          return (
            <Panel key={tier.id} className="p-5">
              <div className="flex items-center gap-3">
                <TierEmblem tier={tier} size={44} />
                <div>
                  <div className="font-display text-lg font-semibold text-ink">{tier.name}</div>
                  <TierBadge tier={tier} />
                </div>
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-faint">Rarity label</dt><dd className="text-ink">{tier.rarityLabel}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-faint">Max supply</dt><dd className="font-mono text-ink">{tier.maxSupply > 0 ? tier.maxSupply : "open"}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-faint">Minted</dt><dd className="font-mono text-ink">{dist?.count ?? 0}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-faint">Legacy rarity mapping</dt><dd className="font-mono text-ink">{tier.legacyRarity}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-faint">Reveal duration</dt><dd className="font-mono text-ink">{tier.revealMs / 1000}s</dd></div>
              </dl>
              <p className="mt-4 border-t border-line pt-4 text-sm leading-relaxed text-muted">{tier.description}</p>
            </Panel>
          );
        })}
      </div>

      <section className="mt-14 grid gap-6 md:grid-cols-2">
        <Panel className="p-6">
          <MicroLabel bright>Rules</MicroLabel>
          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
            <li className="flex gap-2"><span className="text-accent">01</span> Rarity is determined at mint and is immutable for the token&apos;s lifetime.</li>
            <li className="flex gap-2"><span className="text-accent">02</span> Tier caps (max supply) are enforced before minting; no tier mints beyond its supply.</li>
            <li className="flex gap-2"><span className="text-accent">03</span> Arena performance never changes genesis rarity, and rarity never changes the Arena rating.</li>
            <li className="flex gap-2"><span className="text-accent">04</span> The legacy rarity field maps deterministically onto the five genesis tiers (see the table).</li>
          </ul>
        </Panel>
        <Panel className="p-6">
          <MicroLabel bright>Two independent scales</MicroLabel>
          <div className="mt-4 space-y-4 text-sm">
            <div className="rounded-xl border border-line bg-obsidian/50 p-4">
              <div className="font-semibold text-ink">Genesis rarity</div>
              <p className="mt-1 text-muted">How the NFT was created and how scarce the series is: INITIATE, ASCENDANT, ELITE, SOVEREIGN, TRANSCENDENT.</p>
            </div>
            <div className="rounded-xl border border-line bg-obsidian/50 p-4">
              <div className="font-semibold text-ink">Arena capability rank</div>
              <p className="mt-1 text-muted">What the agent has demonstrated in verified simulations: Unverified, Tested, Proven, Expert, Champion, Grandmaster.</p>
            </div>
            <AttributionNote />
          </div>
        </Panel>
      </section>
    </div>
  );
}

export function GenesisCollections() {
  const data = useApi<GenesisOverview>("/api/genesis");
  const agents = data.data?.agents ?? [];
  const groups = new Map<string, typeof agents>();
  for (const a of agents) {
    const key = a.collectionId ?? "uncollected";
    const list = groups.get(key) ?? [];
    list.push(a);
    groups.set(key, list);
  }
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Genesis Protocol · Collections"
        title="Genesis collections"
        description="Agents grouped by collection, with tier distribution and current supply."
        actions={<Button variant="secondary" href="/genesis">← Genesis</Button>}
      />
      <div className="mt-10">
        {data.loading ? (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-40" />)}
          </div>
        ) : groups.size === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-obsidian/40 p-10 text-center text-sm text-muted">
            No collections with agents yet.
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {[...groups.entries()].map(([collectionId, list]) => (
              <Panel key={collectionId} className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-semibold text-ink">{collectionId === "uncollected" ? "Uncollected" : collectionId}</h2>
                  <Badge tone="outline">{list.length} agents</Badge>
                </div>
                <div className="mt-4 space-y-2">
                  {GENESIS_TIERS.map((tier) => {
                    const count = list.filter((a) => a.genesisTier === tier.id).length;
                    if (count === 0) return null;
                    return (
                      <div key={tier.id} className="flex items-center justify-between text-sm">
                        <TierBadge tier={tier} />
                        <span className="font-mono text-ink">{count}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-4 border-t border-line pt-4">
                  <Button variant="outline" size="sm" href={`/collections/${collectionId}`}>View collection</Button>
                </div>
              </Panel>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function GenesisHistory() {
  const data = useApi<GenesisOverview>("/api/genesis");
  const agents = data.data?.agents ?? [];
  const sorted = [...agents].sort((a, b) => +new Date(b.mintedAt ?? b.createdAt) - +new Date(a.mintedAt ?? a.createdAt));
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Genesis Protocol · History"
        title="Genesis history"
        description="Every agent's origin, in chronological order — mint timestamp, tier, token and chain."
        actions={<Button variant="secondary" href="/genesis">← Genesis</Button>}
      />
      <Panel className="mt-10 overflow-hidden">
        {data.loading ? (
          <div className="space-y-2 p-4">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : sorted.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">No genesis events recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[10px] uppercase tracking-[0.14em] text-faint">
                  <th className="px-4 py-3 font-mono font-normal">when</th>
                  <th className="px-4 py-3 font-mono font-normal">agent</th>
                  <th className="px-4 py-3 font-mono font-normal">tier</th>
                  <th className="px-4 py-3 font-mono font-normal">token</th>
                  <th className="px-4 py-3 font-mono font-normal">chain</th>
                  <th className="px-4 py-3 text-right font-mono font-normal">reveal</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((a) => (
                  <tr key={a.id} className="border-b border-line/40 last:border-0">
                    <td className="px-4 py-3 font-mono text-xs text-faint">
                      <Clock className="mr-1 inline size-3" aria-hidden="true" />
                      {new Date(a.mintedAt ?? a.createdAt).toISOString().replace("T", " ").slice(0, 19)}
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/agents/${a.id}`} className="font-medium text-ink hover:text-accent">{a.name}</Link>
                    </td>
                    <td className="px-4 py-3">
                      <TierBadge tier={GENESIS_TIERS.find((t) => t.id === a.genesisTier) ?? GENESIS_TIERS[0]} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{a.tokenId ? `#${a.tokenId}` : "draft"}</td>
                    <td className="px-4 py-3 font-mono text-xs text-muted">{a.chainId ?? "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <Link href={`/genesis/reveal/${a.id}`} className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
                        Replay <ArrowRight className="size-3" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <p className="mt-6 flex items-center gap-2 text-xs text-faint">
        <ShieldCheck className="size-3.5" aria-hidden="true" /> Origin records are derived from actual mint records; nothing is simulated.
      </p>
    </div>
  );
}
