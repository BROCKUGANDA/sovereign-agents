import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonProblem } from "@/lib/api-utils";
import { currentVerifiedCredentials, verifyCredentialSignature } from "@/lib/arena/verified";

export const dynamic = "force-dynamic";

/**
 * GET /api/arena/credentials?agentId=&id=&verified=
 *
 * Performance credentials. `verified=true` returns only evaluator-signed
 * runtime credentials that are currently valid for the agent's version and
 * runtime fingerprint. Simulated matches are labelled `kind: "exhibition"`.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const agentId = searchParams.get("agentId");
  const id = searchParams.get("id");
  const verifiedOnly = searchParams.get("verified") === "1" || searchParams.get("verified") === "true";
  let list = db.arenaCredentials ?? [];
  if (id) {
    const found = list.find((c) => c.id === id);
    if (!found) return jsonProblem(404, "Credential not found");
    return NextResponse.json({ credential: found, signatureValid: found.verified ? verifyCredentialSignature(found) : false }, { headers: { "Cache-Control": "no-store" } });
  }
  if (agentId) list = list.filter((c) => c.agentId === agentId);
  if (verifiedOnly) {
    const currentIds = new Set(agentId ? currentVerifiedCredentials(agentId).map((c) => c.id) : (db.agents ?? []).flatMap((a) => currentVerifiedCredentials(a.id).map((c) => c.id)));
    list = list.filter((c) => currentIds.has(c.id));
  }
  return NextResponse.json({ credentials: list.slice(0, 200), verifiedOnly }, { headers: { "Cache-Control": "no-store" } });
}
