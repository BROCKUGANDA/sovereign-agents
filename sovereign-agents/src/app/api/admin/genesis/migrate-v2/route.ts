import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin, jsonProblem } from "@/lib/api-utils";
import { migrateToV2Suite, MigrationError, pendingMigrationSummary, listMigrationClaims } from "@/lib/chain/migrate-v2";
import { detectIdentityVersion, getDeployment } from "@/lib/chain/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

/** GET /api/admin/genesis/migrate-v2 — migration status and legacy claim queue. */
export async function GET(req: Request) {
  const gate = requireAdmin(req, "admin");
  if (!gate.ok) return gate.response;
  const current = getDeployment() ?? db.chain;
  let identityVersion: 1 | 2 | null = null;
  if (current) {
    identityVersion = current.identityVersion ?? (await detectIdentityVersion(current.contracts.identity));
  }
  return NextResponse.json(
    {
      deployed: !!current,
      chain: current
        ? {
            chainId: current.chainId,
            deployer: current.deployer,
            identity: current.contracts.identity,
            identityVersion,
            migrationRequired: identityVersion === 1,
            voucherSigner: current.voucherSigner ?? null,
            legacyDeployments: current.legacyDeployments ?? [],
            migration: current.migration ?? null,
          }
        : null,
      summary: pendingMigrationSummary(current?.chainId),
      claims: listMigrationClaims().slice(0, 200),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * POST /api/admin/genesis/migrate-v2 — owner only.
 * Detects a legacy V1 identity deployment, deploys the full V2 suite, switches
 * the active configuration, preserves the V1 addresses as legacyDeployments
 * and opens a V2 replacement claim for every existing legacy agent.
 */
export async function POST(req: Request) {
  const gate = requireAdmin(req, "owner");
  if (!gate.ok) return gate.response;
  try {
    const result = await migrateToV2Suite({ actor: gate.address });
    return NextResponse.json(
      {
        migrated: result.migrated,
        alreadyV2: result.alreadyV2,
        fromIdentity: result.fromIdentity,
        toIdentity: result.toIdentity,
        legacyAgents: result.legacyAgents,
        cancelledListings: result.cancelledListings,
        claims: result.claims.map((c) => ({ id: c.id, agentId: c.agentId, legacyTokenId: c.legacyTokenId, status: c.status })),
        deployment: {
          chainId: result.deployment.chainId,
          identity: result.deployment.contracts.identity,
          voucherSigner: result.deployment.voucherSigner,
          identityVersion: result.deployment.identityVersion,
          migration: result.deployment.migration,
        },
      },
      { status: result.migrated ? 201 : 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    if (e instanceof MigrationError) return jsonProblem(e.status, "Migration rejected", e.message);
    return jsonProblem(500, "Migration failed", e instanceof Error ? e.message : String(e));
  }
}
