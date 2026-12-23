import { NextResponse } from "next/server";
import { addAudit, db, isAdminAddress } from "@/lib/db";
import { jsonProblem, ok, parseBody, getSession, requireAdmin } from "@/lib/api-utils";
import { PLATFORM } from "@/lib/catalog";

export const dynamic = "force-dynamic";

/** Platform configuration — marketplace fee and emergency mint suspension. */
export async function GET(req: Request) {
  const session = getSession(req);
  return ok({
    platformFeeBps: db.platformFeeBps,
    mintingPaused: db.mintingPaused,
    maxFeeBps: PLATFORM.maxFeeBps,
    maxRoyaltyBps: PLATFORM.maxRoyaltyBps,
    /** True when the request carries the platform administrator's wallet session. */
    isAdmin: isAdminAddress(session?.address),
  });
}

export async function PATCH(req: Request) {
  const gate = requireAdmin(req);
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { platformFeeBps, mintingPaused } = parsed.body;
  const changes: string[] = [];

  if (platformFeeBps !== undefined) {
    if (typeof platformFeeBps !== "number" || !Number.isFinite(platformFeeBps) || platformFeeBps < 0 || platformFeeBps > PLATFORM.maxFeeBps) {
      return jsonProblem(400, "Invalid fee", `platformFeeBps must be between 0 and ${PLATFORM.maxFeeBps}`);
    }
    db.platformFeeBps = Math.round(platformFeeBps);
    changes.push(`fee ${db.platformFeeBps / 100}%`);
  }
  if (mintingPaused !== undefined) {
    if (typeof mintingPaused !== "boolean") return jsonProblem(400, "Invalid mintingPaused", "mintingPaused must be a boolean");
    db.mintingPaused = mintingPaused;
    changes.push(`minting ${mintingPaused ? "paused" : "resumed"}`);
  }
  if (changes.length === 0) return jsonProblem(400, "Nothing to update");
  addAudit({
    actor: gate.address,
    action: "Platform configuration updated",
    target: changes.join(" · "),
    category: "contracts",
    severity: "warn",
  });
  return NextResponse.json(
    { platformFeeBps: db.platformFeeBps, mintingPaused: db.mintingPaused },
    { headers: { "Cache-Control": "no-store" } }
  );
}
