import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonProblem } from "@/lib/api-utils";
import { resolveGenesis, getGenesisRecord, getGenesisCompletions, provenanceGaps, eligibleIntroEvents } from "@/lib/genesis-protocol";
import { agentArenaStats } from "@/lib/arena";
import { currentVerifiedCredentials, verifiedCapabilityIds } from "@/lib/arena/verified";
import { publicRuntimeConnection } from "@/lib/arena/runtime-registry";
import { listMigrationClaims } from "@/lib/chain/migrate-v2";

export const dynamic = "force-dynamic";

/**
 * GET /api/agents/[id]/passport — canonical server-side Agent Passport.
 * Includes sealed genesis fields, provenance gaps, append-only owner
 * attestations, verified capabilities/credentials and history summaries.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = db.agents.find((a) => a.id === id);
  if (!agent) return jsonProblem(404, "Agent not found");
  const g = resolveGenesis(agent);
  const stats = agentArenaStats(id);
  const matches = (db.arenaMatches ?? []).filter((m) => m.agentAId === id || m.agentBId === id);
  const credentials = (db.arenaCredentials ?? []).filter((c) => c.agentId === id);
  const valid = currentVerifiedCredentials(id);
  const validIds = new Set(valid.map((c) => c.id));
  const record = getGenesisRecord(id);
  const versions = (db.versions ?? []).filter((v) => v.agentId === id);
  const deployments = (db.deployments ?? []).filter((d) => d.agentId === id);
  const licenses = (db.licenses ?? []).filter((l) => l.agentId === id);
  return NextResponse.json(
    {
      agentId: id,
      identity: { name: agent.name, tagline: agent.tagline, category: agent.category, version: agent.version, status: agent.status, owner: agent.owner, creatorId: agent.creatorId, tokenId: agent.tokenId ?? null, contract: agent.contract ?? null, chainId: agent.chainId ?? null, mintedAt: agent.mintedAt ?? null },
      genesis: {
        tier: g.tier.id,
        tierLabel: g.tier.name,
        rarity: g.tier.rarityLabel,
        origin: g.originLabel,
        source: g.source,
        legacy: g.legacy,
        edition: record ? { number: record.editionNumber, supplyCap: record.supplyCap } : null,
        sealed: record
          ? { templateId: record.templateId, parentAgentId: record.parentAgentId, importFramework: record.importFramework, contributors: record.contributors, metadataCid: record.metadataCid, mintTxHash: record.mintTxHash }
          : null,
        gaps: provenanceGaps(agent),
        completions: getGenesisCompletions(id),
      },
      capabilities: {
        declared: agent.capabilities,
        verified: verifiedCapabilityIds(id),
        rank: stats.rank,
        verifiedMatches: stats.verifiedMatches,
        exhibitionMatches: stats.exhibitionMatches,
        verifiedCredentials: valid,
        staleVerifiedCredentials: credentials.filter((c) => c.verified && !validIds.has(c.id)),
        exhibitionCredentials: credentials.filter((c) => !c.verified),
      },
      arena: { ...stats, matches: matches.map((m) => ({ id: m.id, world: m.world, verified: m.verified === true && m.engine === "runtime", scores: m.scores, winner: m.winner, label: m.label ?? null })) },
      evolution: versions,
      metaverse: { deployments, eligibleIntroEvents: eligibleIntroEvents(agent) },
      ownership: { provenance: agent.provenance, licenses, migrationClaims: listMigrationClaims(id) },
      runtime: publicRuntimeConnection(id),
      note: "This passport is derived from live platform records. Runtime credentials and private configuration are never included.",
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
