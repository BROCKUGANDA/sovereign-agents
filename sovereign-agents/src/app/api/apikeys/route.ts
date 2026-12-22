import { NextResponse } from "next/server";
import { createApiKey, getApiKeys, revokeApiKey } from "@/lib/db";
import { isId, jsonProblem, readJsonBody, sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

const VALID_SCOPES = new Set([
  "agents:read", "agents:write", "licenses:read", "licenses:write",
  "deployments:read", "deployments:write", "analytics:read", "activity:read",
]);

/** Developer API keys — GET list, POST create, DELETE revoke. */
export async function GET() {
  return NextResponse.json({ keys: getApiKeys() });
}

export async function POST(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { label, scopes } = parsed.body;
  const cleanLabel = sanitizeText(label, 60);
  if (cleanLabel.length < 3) return jsonProblem(400, "Label too short");
  const cleanScopes = Array.isArray(scopes)
    ? scopes.filter((s): s is string => typeof s === "string" && VALID_SCOPES.has(s)).slice(0, 8)
    : [];
  if (cleanScopes.length === 0) return jsonProblem(400, "At least one valid scope is required");
  const key = createApiKey(cleanLabel, cleanScopes);
  return NextResponse.json({ key }, { status: 201 });
}

export async function DELETE(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { id } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid key id");
  const key = revokeApiKey(id);
  if (!key) return jsonProblem(404, "Key not found");
  return NextResponse.json({ key });
}
