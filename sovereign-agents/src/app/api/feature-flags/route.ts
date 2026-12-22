import { NextResponse } from "next/server";
import { getFeatureFlags, setFeatureFlag } from "@/lib/db";
import { jsonProblem, readJsonBody } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Feature flags — GET all, PATCH toggle/rollout (admin console). */
export async function GET() {
  return NextResponse.json({ flags: getFeatureFlags() });
}

export async function PATCH(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { key, enabled, rollout } = parsed.body;
  if (typeof key !== "string" || !/^[a-z0-9-]{2,48}$/.test(key)) {
    return jsonProblem(400, "Invalid flag key");
  }
  const patch: { enabled?: boolean; rollout?: number } = {};
  if (typeof enabled === "boolean") patch.enabled = enabled;
  if (typeof rollout === "number" && rollout >= 0 && rollout <= 100) patch.rollout = Math.round(rollout);
  if (Object.keys(patch).length === 0) return jsonProblem(400, "Nothing to update");
  const flag = setFeatureFlag(key, patch);
  if (!flag) return jsonProblem(404, "Flag not found");
  return NextResponse.json({ flag });
}
