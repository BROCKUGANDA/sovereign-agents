import { NextResponse } from "next/server";
import { getAgent, getListings } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Watchlist hydration — given ?ids=ls-1,ls-2 returns the full listing + agent
 * data for listings the user starred (stored client-side in preferences).
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const ids = (searchParams.get("ids") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[a-zA-Z0-9_-]{1,32}$/.test(s))
    .slice(0, 40);
  if (ids.length === 0) return NextResponse.json({ items: [] });

  const items = getListings()
    .filter((l) => ids.includes(l.id))
    .map((l) => {
      const agent = getAgent(l.agentId);
      return {
        listing: l,
        agent: agent
          ? { id: agent.id, name: agent.name, tagline: agent.tagline, form: agent.form, rarity: agent.rarity, tokenId: agent.tokenId }
          : null,
      };
    });
  return NextResponse.json({ items });
}
