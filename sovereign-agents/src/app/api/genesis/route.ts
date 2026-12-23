import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { GENESIS_TIERS } from "@/lib/genesis";
import { genesisOverviewAgents, tierDistribution, GENESIS_SOURCE_LABELS } from "@/lib/genesis-protocol";

export const dynamic = "force-dynamic";

/**
 * GET /api/genesis — genesis overview: agents with authoritative resolved
 * tiers, tier distribution against supply caps, collections, templates and
 * lifecycle records.
 */
export async function GET() {
  const agents = genesisOverviewAgents();
  const distribution = tierDistribution();
  const recent = agents
    .filter((a) => a.status !== "draft")
    .sort((a, b) => +new Date(b.mintedAt ?? b.createdAt) - +new Date(a.mintedAt ?? a.createdAt))
    .slice(0, 20)
    .map((a) => ({ agentId: a.id, agentName: a.name, tier: a.genesisTier, source: a.genesisSource ?? null, origin: a.genesisOriginLabel, legacy: a.genesisLegacy, at: a.mintedAt ?? a.createdAt }));
  return NextResponse.json(
    {
      agents,
      distribution,
      recent,
      tiers: GENESIS_TIERS.map((t) => ({ id: t.id, name: t.name, rarity: t.rarityLabel, maxSupply: t.maxSupply, color: t.color, revealMs: t.revealMs, vfx: t.vfx, description: t.description })),
      sources: GENESIS_SOURCE_LABELS,
      collections: db.genesisCollections ?? [],
      templates: db.genesisTemplates ?? [],
      records: (db.genesisRecords ?? []).slice(0, 100),
      lifecycles: (db.mintLifecycles ?? []).slice(0, 100),
      events: (db.genesisEvents ?? []).slice(0, 100),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
