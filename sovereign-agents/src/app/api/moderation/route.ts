import { NextResponse } from "next/server";
import { addAudit, getModeration, reportItem, resolveModeration } from "@/lib/db";
import { cleanString, jsonProblem, ok, parseBody, getSession, requireAdmin } from "@/lib/api-utils";
import { isId, sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

const STATUSES = ["pending", "approved", "rejected"];
const KINDS = ["agent", "listing", "review"];

/** Moderation queue — GET ?status= (admin), POST report (public), PATCH approve/reject (admin). */
export async function GET(req: Request) {
  const gate = requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  if (status !== null && !STATUSES.includes(status)) {
    return jsonProblem(400, "Invalid status", `status must be one of: ${STATUSES.join(", ")}`);
  }
  return ok({ items: getModeration((status as "pending" | "approved" | "rejected" | null) ?? undefined) });
}

/** File a moderation report (used by the "Report agent" flow on agent pages). */
export async function POST(req: Request) {
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { kind, refId, refLabel, reason, detail } = parsed.body;
  if (typeof kind !== "string" || !KINDS.includes(kind)) {
    return jsonProblem(400, "Invalid kind", `kind must be one of: ${KINDS.join(", ")}`);
  }
  if (!isId(refId)) return jsonProblem(400, "Invalid reference id");
  const cleanReason = cleanString(reason, 80);
  if (cleanReason.length < 2) return jsonProblem(400, "Reason required");
  const cleanDetail = sanitizeText(detail, 2000);
  const session = getSession(req);
  const item = reportItem({
    kind: kind as "agent" | "listing" | "review",
    refId,
    refLabel: cleanString(refLabel, 120) || refId,
    reason: cleanReason,
    detail: cleanDetail,
    reporter: session?.address ?? "anonymous",
  });
  return NextResponse.json({ item }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: Request) {
  const gate = requireAdmin(req);
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { id, action } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid item id");
  if (action !== "approved" && action !== "rejected") {
    return jsonProblem(400, "Invalid action", "Use approved or rejected");
  }
  const item = resolveModeration(id, action);
  if (!item) return jsonProblem(404, "Item not found");
  addAudit({
    actor: gate.address,
    action: action === "approved" ? "Moderation report approved" : "Moderation report rejected",
    target: `${item.refLabel} (${item.id})`,
    category: "users",
    severity: action === "approved" ? "warn" : "info",
  });
  return ok({ item });
}
