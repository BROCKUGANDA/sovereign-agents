import { NextResponse } from "next/server";
import { addAudit, createApiKey, getApiKeys, revokeApiKey } from "@/lib/db";
import { cleanString, jsonProblem, ok, parseBody, requireAdmin } from "@/lib/api-utils";
import { isId } from "@/lib/security";

export const dynamic = "force-dynamic";

const VALID_SCOPES = new Set([
  "agents:read", "agents:write", "licenses:read", "licenses:write",
  "deployments:read", "deployments:write", "analytics:read", "activity:read",
]);

/** Developer API keys — GET list (admin), POST create (admin), DELETE revoke (admin). */
export async function GET(req: Request) {
  const gate = requireAdmin(req);
  if (!gate.ok) return gate.response;
  const keys = getApiKeys().map((k) => ({ ...k, prefix: k.prefix }));
  return ok({ keys });
}

export async function POST(req: Request) {
  const gate = requireAdmin(req);
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { label, scopes } = parsed.body;
  const cleanLabel = cleanString(label, 60);
  if (cleanLabel.length < 3) return jsonProblem(400, "Label too short", "Label must be at least 3 characters");
  const cleanScopes = Array.isArray(scopes)
    ? [...new Set(scopes.filter((s): s is string => typeof s === "string" && VALID_SCOPES.has(s)))].slice(0, 8)
    : [];
  if (cleanScopes.length === 0) return jsonProblem(400, "At least one valid scope is required");
  const key = createApiKey(cleanLabel, cleanScopes);
  addAudit({ actor: gate.address, action: "API key created", target: `${key.label} (${key.id})`, category: "security", severity: "info" });
  return NextResponse.json({ key }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(req: Request) {
  const gate = requireAdmin(req);
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { id } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid key id");
  const key = revokeApiKey(id);
  if (!key) return jsonProblem(404, "Key not found");
  addAudit({ actor: gate.address, action: "API key revoked", target: `${key.label} (${key.id})`, category: "security", severity: "warn" });
  return ok({ key });
}
