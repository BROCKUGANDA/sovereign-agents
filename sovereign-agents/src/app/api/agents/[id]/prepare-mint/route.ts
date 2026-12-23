import { NextResponse } from "next/server";
import { getSession, parseBody, jsonProblem } from "@/lib/api-utils";
import { getAdminRole } from "@/lib/db";
import { prepareMint, GenesisError } from "@/lib/genesis-protocol";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/agents/[id]/prepare-mint
 *
 * Server-authoritative genesis preparation. Validates the draft and origin,
 * assigns the tier from policy, reserves an edition, signs an EIP-712 voucher
 * enforced by AgentIdentityNFTV2 and persists the mint lifecycle.
 *
 * The caller cannot choose a tier. Any `requestedTier` other than the one
 * policy assigns is rejected with 403 unless an administrator is pinning a
 * tier inside an official collection.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect the owner wallet to prepare a genesis mint");
  const parsed = await parseBody(req, 32 * 1024);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;
  const role = getAdminRole(session.address);

  try {
    const result = await prepareMint({
      agentId: id,
      actor: session.address,
      isAdmin: role === "owner" || role === "admin",
      source: typeof body.source === "string" ? body.source : undefined,
      collectionId: typeof body.collectionId === "string" ? body.collectionId : null,
      templateId: typeof body.templateId === "string" ? body.templateId : null,
      parentAgentId: typeof body.parentAgentId === "string" ? body.parentAgentId : null,
      requestedTier: typeof body.requestedTier === "string" ? body.requestedTier : null,
      contributors: body.contributors,
      importFramework: typeof body.importFramework === "string" ? body.importFramework : null,
      importSourceUrl: typeof body.importSourceUrl === "string" ? body.importSourceUrl : null,
      importRightsConfirmed: body.importRightsConfirmed === true,
      idempotencyKey: typeof body.idempotencyKey === "string" ? body.idempotencyKey : null,
    });
    return NextResponse.json(result, { status: result.reused ? 200 : 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof GenesisError) return jsonProblem(e.status, e.title, e.message, { code: e.code });
    return jsonProblem(500, "Could not prepare mint", e instanceof Error ? e.message : String(e));
  }
}
