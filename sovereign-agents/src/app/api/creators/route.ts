import { NextResponse } from "next/server";
import { addAudit, db, persist } from "@/lib/db";
import { jsonProblem, ok, requireAdmin } from "@/lib/api-utils";
import { isAddress } from "@/lib/security";

export const dynamic = "force-dynamic";

/** GET /api/creators — public creator records (id, name, handle, address, verified, followers, joinedAt). */
export async function GET() {
  return NextResponse.json(
    {
      creators: db.creators.map((c) => ({
        id: c.id,
        name: c.name,
        handle: c.handle,
        address: c.address,
        bio: c.bio,
        verified: c.verified,
        followers: c.followers,
        joinedAt: c.joinedAt,
      })),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * PATCH /api/creators — admin: set a creator's verified flag.
 * Body: { creatorId?: string, address?: string, verified: boolean }
 */
export async function PATCH(req: Request) {
  const gate = requireAdmin(req, "operator");
  if (!gate.ok) return gate.response;
  const body = (await req.json().catch(() => null)) as { creatorId?: string; address?: string; verified?: boolean } | null;
  if (!body || typeof body.verified !== "boolean") return jsonProblem(400, "Invalid request", "verified (boolean) is required");
  const creator = db.creators.find(
    (c) =>
      (typeof body.creatorId === "string" && c.id === body.creatorId) ||
      (isAddress(body.address) && c.address.toLowerCase() === body.address.toLowerCase())
  );
  if (!creator) return jsonProblem(404, "Creator not found");
  creator.verified = body.verified;
  addAudit({
    actor: gate.address,
    action: body.verified ? "Creator verified" : "Creator verification revoked",
    target: `${creator.name} (${creator.id})`,
    category: "users",
    severity: body.verified ? "info" : "warn",
  });
  persist();
  return ok({ creator });
}
