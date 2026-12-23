import { getAuditLog } from "@/lib/db";
import { jsonProblem, ok, requireAdmin } from "@/lib/api-utils";
import type { AuditCategory } from "@/lib/types";

export const dynamic = "force-dynamic";

const CATEGORIES: AuditCategory[] = ["security", "contracts", "marketplace", "users", "system"];

/** Audit log — GET ?category=&limit= (admin only) */
export async function GET(req: Request) {
  const gate = requireAdmin(req);
  if (!gate.ok) return gate.response;
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  if (category !== null && !CATEGORIES.includes(category as AuditCategory)) {
    return jsonProblem(400, "Invalid category", `category must be one of: ${CATEGORIES.join(", ")}`);
  }
  const rawLimit = Number(searchParams.get("limit") ?? 100);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 500) : 100;
  return ok({ entries: getAuditLog(category as AuditCategory | undefined, limit) });
}
