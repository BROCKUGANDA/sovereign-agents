import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { CATEGORIES } from "@/lib/catalog";
import { PageHeader, Panel } from "@/components/ui/panel";
import { AgentsBrowser, type BrowserListing } from "@/components/discovery/agents-browser";
import { Reveal } from "@/components/discovery/reveal";

export const instant = false;

export const metadata: Metadata = {
  title: "Agent Index — Sovereign Agents",
  description:
    "Browse every sovereign agent on the platform. Filter by discipline, capability, rarity and chain; sort by signal, recency or price.",
};

type SearchParams = Promise<{ [key: string]: string | string[] | undefined }>;

export default async function AgentsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const agents = db.agents.filter((a) => a.status !== "draft");
  const creators = db.creators;

  const listings: BrowserListing[] = db.listings
    .filter((l) => l.status === "active")
    .map((l) => ({
      id: l.id,
      agentId: l.agentId,
      type: l.type,
      priceEth: l.priceEth,
      topOfferEth: l.topOfferEth,
    }));

  const initialQuery = typeof sp.q === "string" ? sp.q : "";
  const rawCategory = typeof sp.category === "string" ? sp.category : "all";
  const initialCategory = CATEGORIES.some((c) => c.id === rawCategory) ? rawCategory : "all";

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <Reveal>
        <PageHeader
          eyebrow="Discovery · agent index"
          title={
            <>
              The <span className="text-spectrum">complete agent index</span>
            </>
          }
          description="Every minted identity on the platform, one searchable cut. Combine disciplines, capabilities, rarity tiers and chains — the index reshapes as you refine."
        />
      </Reveal>

      <Reveal delay={0.08} className="mt-10">
        <AgentsBrowser
          key={`${initialQuery}|${initialCategory}`}
          agents={agents}
          creators={creators}
          listings={listings}
          initialQuery={initialQuery}
          initialCategory={initialCategory}
        />
      </Reveal>

      <Reveal delay={0.1} className="mt-16">
        <Panel className="flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div>
            <div className="micro text-accent">cross-navigation</div>
            <p className="mt-1.5 text-sm text-muted">
              Prefer browsing by world? Jump into curated collections, or follow the creators shaping the constellation.
            </p>
          </div>
          <div className="flex gap-3">
            <Link
              href="/collections"
              className="rounded-xl border border-line bg-raised/50 px-4 py-2 text-sm text-muted transition-colors hover:border-accent/40 hover:text-accent"
            >
              Collections
            </Link>
            <Link
              href="/explore"
              className="rounded-xl border border-line bg-raised/50 px-4 py-2 text-sm text-muted transition-colors hover:border-cyanx/40 hover:text-cyanx"
            >
              Back to Explore
            </Link>
          </div>
        </Panel>
      </Reveal>
    </div>
  );
}
