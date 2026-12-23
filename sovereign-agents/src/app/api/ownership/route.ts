import { NextResponse } from "next/server";
import { jsonProblem } from "@/lib/api-utils";
import { checkTokenOwnership, parseOwnershipQuery, OwnershipQueryError } from "@/lib/chain/ownership";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * GET /api/ownership?standard=erc721|erc1155&contract=&tokenId=&address=
 *
 * Read-only ownership resolution adapter. ERC-721 uses ownerOf; ERC-1155 uses
 * balanceOf > 0. No transaction or signing is involved.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  try {
    const result = await checkTokenOwnership(parseOwnershipQuery(searchParams));
    return NextResponse.json({ ownership: result }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof OwnershipQueryError) return jsonProblem(e.status, "Ownership check failed", e.message);
    return jsonProblem(502, "Ownership read failed", e instanceof Error ? e.message : String(e));
  }
}
