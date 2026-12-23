import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin, parseBody, jsonProblem } from "@/lib/api-utils";
import { createGenesisCollection, updateGenesisCollection, GenesisError } from "@/lib/genesis-protocol";

export const dynamic = "force-dynamic";

/** GET /api/genesis/collections — public list of genesis collections and tier policies. */
export async function GET() {
  return NextResponse.json(
    { collections: db.genesisCollections ?? [] },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * POST /api/genesis/collections — admin only. Creates an official genesis
 * collection with fixed supply and per-tier policies.
 */
export async function POST(req: Request) {
  const gate = requireAdmin(req, "admin");
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req, 64 * 1024);
  if (!parsed.ok) return parsed.response;
  try {
    const collection = createGenesisCollection({ actor: gate.address, ...parsed.body });
    return NextResponse.json({ collection }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof GenesisError) return jsonProblem(e.status, e.title, e.message);
    return jsonProblem(500, "Could not create collection", e instanceof Error ? e.message : String(e));
  }
}

/** PATCH /api/genesis/collections — admin only. Update status/supply/name. */
export async function PATCH(req: Request) {
  const gate = requireAdmin(req, "admin");
  if (!gate.ok) return gate.response;
  const parsed = await parseBody(req, 32 * 1024);
  if (!parsed.ok) return parsed.response;
  const id = typeof parsed.body.id === "string" ? parsed.body.id : "";
  if (!id) return jsonProblem(400, "Collection id required");
  try {
    const collection = updateGenesisCollection(
      id,
      { status: parsed.body.status, name: parsed.body.name, description: parsed.body.description, supplyCap: parsed.body.supplyCap },
      gate.address
    );
    return NextResponse.json({ collection }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof GenesisError) return jsonProblem(e.status, e.title, e.message);
    return jsonProblem(500, "Could not update collection", e instanceof Error ? e.message : String(e));
  }
}
