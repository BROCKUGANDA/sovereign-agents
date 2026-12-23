import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin, parseBody, jsonProblem } from "@/lib/api-utils";
import { CAPABILITY_IDS } from "@/lib/catalog";
import { createGenesisTemplate, GenesisError } from "@/lib/genesis-protocol";

export const dynamic = "force-dynamic";

/** GET /api/genesis/templates — active genesis blueprints. */
export async function GET() {
  return NextResponse.json({ templates: db.genesisTemplates ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

/** POST /api/genesis/templates — admin only. Create a template blueprint. */
export async function POST(req: Request) {
  const gate = requireAdmin(req, "admin");
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req, 32 * 1024);
  if (!parsed.ok) return parsed.response;
  try {
    const template = createGenesisTemplate(
      {
        actor: gate.address,
        name: parsed.body.name,
        description: parsed.body.description,
        creatorId: parsed.body.creatorId,
        capabilities: parsed.body.capabilities,
        allowedCustomizations: parsed.body.allowedCustomizations,
        license: parsed.body.license,
        sourceAgentId: parsed.body.sourceAgentId,
      },
      CAPABILITY_IDS
    );
    return NextResponse.json({ template }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof GenesisError) return jsonProblem(e.status, e.title, e.message);
    return jsonProblem(500, "Could not create template", e instanceof Error ? e.message : String(e));
  }
}
