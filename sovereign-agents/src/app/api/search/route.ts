import { NextResponse } from "next/server";
import { getAgents, getCollections, getCreators, getListings } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Fuzzy subsequence scoring with position bonuses. */
function score(haystack: string, needle: string): number {
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase();
  if (!n) return 0;
  if (h.startsWith(n)) return 100;
  const idx = h.indexOf(n);
  if (idx >= 0) return 80 - Math.min(idx, 40);
  // subsequence match
  let hi = 0;
  let hits = 0;
  for (const ch of n) {
    const found = h.indexOf(ch, hi);
    if (found === -1) return 0;
    hits += found === hi ? 2 : 1;
    hi = found + 1;
  }
  return Math.min(50, hits);
}

/** Global search across agents, collections, creators and listings. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) {
    return NextResponse.json({ agents: [], collections: [], creators: [], listings: [] });
  }

  const allAgents = getAgents();

  const agents = allAgents
    .map((a) => ({ a, s: Math.max(score(a.name, q), score(a.tagline, q), score(a.category, q), score(a.capabilities.join(" "), q)) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s)
    .slice(0, 5)
    .map(({ a }) => ({ id: a.id, name: a.name, tagline: a.tagline }));

  const collections = getCollections()
    .map((c) => ({ c, s: score(c.name + " " + c.description, q) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s)
    .slice(0, 3)
    .map(({ c }) => ({ id: c.id, name: c.name }));

  const creators = getCreators()
    .map((c) => ({ c, s: Math.max(score(c.name, q), score(c.handle, q)) }))
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s)
    .slice(0, 3)
    .map(({ c }) => ({ id: c.id, name: c.name, handle: c.handle }));

  const listings = getListings()
    .filter((l) => l.status === "active")
    .map((l) => {
      const agent = allAgents.find((a) => a.id === l.agentId);
      return { l, name: agent?.name ?? l.agentId, s: score(agent?.name ?? "", q) };
    })
    .filter((x) => x.s > 0)
    .sort((x, y) => y.s - x.s)
    .slice(0, 3)
    .map(({ l, name }) => ({ id: l.id, name, priceEth: l.priceEth }));

  return NextResponse.json({ agents, collections, creators, listings });
}
