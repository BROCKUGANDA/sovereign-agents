import { NextResponse } from "next/server";
import {
  addAudit,
  createApproval,
  db,
  getAdminAddress,
  getAdminRole,
  getApproval,
  hasAdminPermission,
  resolveApproval,
} from "@/lib/db";
import { jsonProblem, ok, getSession, requireAdmin, parseWithSchema } from "@/lib/api-utils";
import { platformConfigSchema } from "@/lib/schemas";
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
    /** True when the request carries an administrator wallet session (any RBAC role). */
    isAdmin: hasAdminPermission(session?.address, "viewer"),
    role: getAdminRole(session?.address),
    adminAddress: getAdminAddress(),
    pendingApprovals: db.approvals.filter((a) => a.status === "pending").slice(0, 20),
  });
}

/**
 * Update platform configuration. Requires the `admin` role.
 * - An `owner` applies the change immediately (and can approve pending requests).
 * - An `admin` creates a pending approval that an owner (or a second admin) must approve
 *   via { approvalId, decision: "approved" | "rejected" } — two-person control for
 *   high-impact settings.
 */
export async function PATCH(req: Request) {
  const gate = requireAdmin(req, "admin");
  if (!gate.ok) return gate.response;
  const parsed = await parseWithSchema(req, platformConfigSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  // ── approval decision path ──
  if (typeof body.approvalId === "string") {
    if (gate.role !== "owner") {
      return jsonProblem(403, "Owner approval required", "Only an owner may decide pending configuration approvals");
    }
    const pending = getApproval(body.approvalId);
    if (!pending || pending.status !== "pending") return jsonProblem(404, "Approval not found or already resolved");
    if (pending.requestedBy.toLowerCase() === gate.address.toLowerCase()) {
      return jsonProblem(403, "Second-party approval required", "The requester cannot approve their own change");
    }
    if (body.decision !== "approved" && body.decision !== "rejected") {
      return jsonProblem(400, "Invalid decision", "decision must be approved or rejected");
    }
    const resolved = resolveApproval(pending.id, body.decision, gate.address);
    if (body.decision === "approved") {
      const applied = applyConfig(pending.payload);
      addAudit({
        actor: gate.address,
        action: "Platform configuration approved",
        target: applied,
        category: "contracts",
        severity: "warn",
      });
      return ok({ platformFeeBps: db.platformFeeBps, mintingPaused: db.mintingPaused, approval: resolved });
    }
    addAudit({ actor: gate.address, action: "Platform configuration rejected", target: pending.id, category: "contracts", severity: "info" });
    return ok({ platformFeeBps: db.platformFeeBps, mintingPaused: db.mintingPaused, approval: resolved });
  }

  // ── validation ──
  const validated = validateConfig(body);
  if (!validated.ok) return validated.response;

  if (gate.role !== "owner") {
    const approval = createApproval({
      action: body.platformFeeBps !== undefined ? "platform-fee" : "mint-pause",
      requestedBy: gate.address,
      payload: validated.patch as Record<string, unknown>,
    });
    addAudit({
      actor: gate.address,
      action: "Platform configuration approval requested",
      target: describePatch(validated.patch),
      category: "contracts",
      severity: "warn",
    });
    return NextResponse.json(
      { pending: true, approval, platformFeeBps: db.platformFeeBps, mintingPaused: db.mintingPaused },
      { status: 202, headers: { "Cache-Control": "no-store" } }
    );
  }

  const result = applyConfig(validated.patch);
  addAudit({
    actor: gate.address,
    action: "Platform configuration updated",
    target: result,
    category: "contracts",
    severity: "warn",
  });
  return NextResponse.json(
    { platformFeeBps: db.platformFeeBps, mintingPaused: db.mintingPaused },
    { headers: { "Cache-Control": "no-store" } }
  );
}

type ConfigPatch = { platformFeeBps?: number; mintingPaused?: boolean };

function validateConfig(body: Record<string, unknown>): { ok: true; patch: ConfigPatch } | { ok: false; response: Response } {
  const patch: ConfigPatch = {};
  if (body.platformFeeBps !== undefined) {
    if (typeof body.platformFeeBps !== "number" || !Number.isFinite(body.platformFeeBps) || body.platformFeeBps < 0 || body.platformFeeBps > PLATFORM.maxFeeBps) {
      return { ok: false, response: jsonProblem(400, "Invalid fee", `platformFeeBps must be between 0 and ${PLATFORM.maxFeeBps}`) };
    }
    patch.platformFeeBps = Math.round(body.platformFeeBps);
  }
  if (body.mintingPaused !== undefined) {
    if (typeof body.mintingPaused !== "boolean") {
      return { ok: false, response: jsonProblem(400, "Invalid mintingPaused", "mintingPaused must be a boolean") };
    }
    patch.mintingPaused = body.mintingPaused;
  }
  if (Object.keys(patch).length === 0) {
    return { ok: false, response: jsonProblem(400, "Nothing to update") };
  }
  return { ok: true, patch };
}

function describePatch(patch: ConfigPatch): string {
  const parts: string[] = [];
  if (patch.platformFeeBps !== undefined) parts.push(`fee ${patch.platformFeeBps / 100}%`);
  if (patch.mintingPaused !== undefined) parts.push(`minting ${patch.mintingPaused ? "paused" : "resumed"}`);
  return parts.join(" · ");
}

function applyConfig(patch: ConfigPatch): string {
  if (patch.platformFeeBps !== undefined) db.platformFeeBps = patch.platformFeeBps;
  if (patch.mintingPaused !== undefined) db.mintingPaused = patch.mintingPaused;
  return describePatch(patch);
}
