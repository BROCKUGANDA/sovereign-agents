import { addAudit, ADMIN_ROLES, db, getAdminRole, setAdminRole, type AdminRole } from "@/lib/db";
import { getSession, jsonProblem, ok, requireAdmin, parseWithSchema } from "@/lib/api-utils";
import { adminRoleSchema } from "@/lib/schemas";
import { isAddress } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Admin role registry (RBAC). GET lists roles; POST grants/revokes (owner only). */
export async function GET(req: Request) {
  const session = getSession(req);
  return ok({
    roles: db.adminRoles,
    me: session ? getAdminRole(session.address) : null,
    available: ADMIN_ROLES,
  });
}

/**
 * Grant or revoke an admin role.
 * Body: { address, role: "admin" | "operator" | "viewer" | "owner" | null }
 * Owner only. The last owner cannot be removed.
 */
export async function POST(req: Request) {
  const gate = requireAdmin(req, "owner");
  if (!gate.ok) return gate.response;
  const parsed = await parseWithSchema(req, adminRoleSchema);
  if (!parsed.ok) return parsed.response;
  const { address, role } = parsed.body;
  if (!isAddress(address)) return jsonProblem(400, "Invalid address", "Expected a 0x address");
  if (role !== null && (typeof role !== "string" || !ADMIN_ROLES.includes(role as AdminRole))) {
    return jsonProblem(400, "Invalid role", `role must be one of ${ADMIN_ROLES.join(", ")} or null`);
  }
  const target = (address as string).toLowerCase();
  const nextRole = role === null ? null : (role as AdminRole);
  // protect the last owner
  const owners = Object.entries(db.adminRoles).filter(([, r]) => r === "owner");
  const isTargetOwner = db.adminRoles[target] === "owner";
  if (isTargetOwner && nextRole !== "owner" && owners.length <= 1) {
    return jsonProblem(409, "Cannot remove the last owner", "Grant owner to another address first");
  }
  if ((role === null || role === undefined) && target === gate.address.toLowerCase()) {
    return jsonProblem(409, "Cannot revoke your own role");
  }
  setAdminRole(target, nextRole);
  addAudit({
    actor: gate.address,
    action: nextRole ? "Admin role granted" : "Admin role revoked",
    target: `${target.slice(0, 10)}… → ${nextRole ?? "none"}`,
    category: "security",
    severity: "warn",
  });
  return ok({ roles: db.adminRoles });
}
