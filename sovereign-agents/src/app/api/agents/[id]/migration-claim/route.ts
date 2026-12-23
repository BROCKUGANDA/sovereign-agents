import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession, jsonProblem } from "@/lib/api-utils";
import { getMigrationClaim, listMigrationClaims, prepareMigrationClaim, MigrationError } from "@/lib/chain/migrate-v2";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** GET /api/agents/[id]/migration-claim — legacy → V2 replacement claim status. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = db.agents.find((a) => a.id === id);
  if (!agent) return jsonProblem(404, "Agent not found");
  const claim = getMigrationClaim(id) ?? null;
  const currentIdentity = db.chain?.contracts.identity?.toLowerCase();
  const needsMigration = agent.status !== "draft" && !!currentIdentity && !!agent.contract && agent.contract.toLowerCase() !== currentIdentity && db.chain?.identityVersion === 2;
  return NextResponse.json(
    {
      agentId: id,
      needsMigration,
      claim: claim ? { id: claim.id, status: claim.status, legacyContract: claim.legacyContract, legacyTokenId: claim.legacyTokenId, newContract: claim.newContract, newTokenId: claim.newTokenId, txHash: claim.txHash } : null,
      history: listMigrationClaims(id).map((c) => ({ id: c.id, status: c.status, legacyTokenId: c.legacyTokenId, newTokenId: c.newTokenId, createdAt: c.createdAt, claimedAt: c.claimedAt ?? null })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * POST /api/agents/[id]/migration-claim — owner prepares (or resumes) a V2
 * replacement mint voucher for a legacy V1 token. Requires the chain to have
 * been migrated to the V2 suite first.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect the current owner wallet to prepare a migration claim");
  try {
    const result = await prepareMigrationClaim(id, session.address);
    return NextResponse.json(result, { status: result.reused ? 200 : 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof MigrationError) return jsonProblem(e.status, "Migration claim rejected", e.message);
    return jsonProblem(500, "Could not prepare migration claim", e instanceof Error ? e.message : String(e));
  }
}
