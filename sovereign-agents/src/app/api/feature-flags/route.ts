import { addAudit, getFeatureFlags, setFeatureFlag } from "@/lib/db";
import { jsonProblem, ok, parseBody, requireAdmin } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/** Feature flags — GET all, PATCH toggle/rollout (admin only). */
export async function GET() {
  return ok({ flags: getFeatureFlags() });
}

export async function PATCH(req: Request) {
  const gate = requireAdmin(req);
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { key, enabled, rollout } = parsed.body;
  if (typeof key !== "string" || !/^[a-z0-9-]{2,48}$/.test(key)) {
    return jsonProblem(400, "Invalid flag key");
  }
  const patch: { enabled?: boolean; rollout?: number } = {};
  if (typeof enabled === "boolean") patch.enabled = enabled;
  if (typeof rollout === "number" && Number.isFinite(rollout) && rollout >= 0 && rollout <= 100) patch.rollout = Math.round(rollout);
  if (Object.keys(patch).length === 0) return jsonProblem(400, "Nothing to update");
  const flag = setFeatureFlag(key, patch);
  if (!flag) return jsonProblem(404, "Flag not found");
  addAudit({ actor: gate.address, action: "Feature flag updated", target: `${key} → ${JSON.stringify(patch)}`, category: "system", severity: "info" });
  return ok({ flag });
}
