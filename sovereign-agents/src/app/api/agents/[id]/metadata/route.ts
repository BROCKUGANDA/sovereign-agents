import { NextResponse } from "next/server";
import { getAgentById } from "@/lib/db";
import { catalogFor } from "@/lib/agent-metadata";
import { genesisMetadata } from "@/lib/genesis";
import { resolveGenesis } from "@/lib/genesis-protocol";
import { jsonProblem } from "@/lib/security";

export const dynamic = "force-dynamic";

/**
 * ERC-721 token metadata (ERC-721 Metadata JSON Schema) served at the
 * `tokenURI` recorded on-chain for an agent, extended with authoritative
 * Genesis Protocol metadata (tier, rarity, source/origin, capabilities).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgentById(id);
  if (!agent) return jsonProblem(404, "Agent not found");
  const base = catalogFor(agent);
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://agents.aiazimara.com";
  const resolved = resolveGenesis(agent);
  const genesis = genesisMetadata({
    agent: {
      ...agent,
      genesisTier: resolved.tier.id,
      genesisSource: resolved.source ?? "creator",
      genesisOrigin: resolved.originLabel,
    },
    image: base.image,
    externalUrl: `${site}/agents/${agent.id}`,
  });
  // Merge: keep the base ERC-721 fields + sovereign block, add genesis attributes/properties.
  const metadata = {
    ...base,
    attributes: genesis.attributes,
    properties: genesis.properties,
  };
  return NextResponse.json(metadata, {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" },
  });
}
