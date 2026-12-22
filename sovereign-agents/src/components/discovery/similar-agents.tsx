import type { Agent, Listing } from "@/lib/types";
import { db } from "@/lib/db";
import { AgentCard } from "@/components/ui/agent-card";

/* ── similar agents ─────────────────────────────────────
   Server component: ranks the index against the current
   agent — shared capabilities first, same discipline as the
   tie-break — and lays the top 4 out on a snap-rail. */

function railPrice(listing: Listing | undefined): { priceEth?: number; listType?: "fixed" | "auction" } {
  if (!listing) return {};
  if (listing.type === "auction") {
    return { priceEth: listing.topOfferEth ?? listing.priceEth, listType: "auction" };
  }
  return { priceEth: listing.priceEth, listType: "fixed" };
}

export function SimilarAgents({ agent }: { agent: Agent }) {
  const ranked = db.agents
    .filter((a) => a.id !== agent.id && a.status !== "draft")
    .map((a) => {
      const shared = a.capabilities.filter((c) => agent.capabilities.includes(c)).length;
      const sameCategory = a.category === agent.category;
      /* capability overlap dominates; discipline breaks the tie */
      return { a, shared, sameCategory, score: shared * 10 + (sameCategory ? 1 : 0) };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score || y.a.favorites - x.a.favorites)
    .slice(0, 4);

  if (ranked.length === 0) return null;

  const creatorName = (id: string) => db.creators.find((c) => c.id === id)?.name;
  const priceOf = (a: Agent) =>
    railPrice(db.listings.find((l) => l.agentId === a.id && l.status === "active"));

  return (
    <section className="mt-16" aria-label="Similar agents">
      <div className="mb-8">
        <div className="micro text-accent">adjacent signals</div>
        <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
          Agents that share {agent.name}&apos;s light
        </h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">
          Ranked by overlapping capabilities, then by discipline — the nearest neighbours in capability space.
        </p>
      </div>
      <div className="snap-rail">
        {ranked.map(({ a, shared }) => (
          <div key={a.id} className="w-[272px] sm:w-[300px]">
            <AgentCard
              agent={a}
              creatorName={creatorName(a.creatorId)}
              {...priceOf(a)}
              className="h-full"
            />
            <p className="micro mt-2 !text-[9px] text-faint">
              {shared} shared {shared === 1 ? "capability" : "capabilities"}
              {a.category === agent.category ? " · same discipline" : ""}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
