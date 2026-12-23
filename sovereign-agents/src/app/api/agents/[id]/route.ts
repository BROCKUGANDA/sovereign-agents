import { NextResponse } from "next/server";
import { getAgent, updateAgent } from "@/lib/db";
import { cleanString, jsonProblem, parseBody, sanitizeCapabilities, sanitizeCategory, sanitizeForm, sanitizeLicenseTerms, sanitizeProvenance, sanitizeRarity, sanitizeRuntime, sanitizeStats, sanitizeTraits, ok, getSession } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgent(id);
  if (!agent) return jsonProblem(404, "Agent not found");
  return ok({ agent });
}

/**
 * Update an agent. Callers must be the connected wallet and the current
 * owner. Only editable configuration fields are accepted — ownership,
 * status, tokenId, contract, chainId, royaltyBps, views and favorites are
 * server-owned and silently dropped (never writable through PATCH).
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const agent = getAgent(id);
  if (!agent) return jsonProblem(404, "Agent not found");

  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before editing an agent");
  if (agent.owner.toLowerCase() !== session.address.toLowerCase()) {
    return jsonProblem(403, "Not the owner", "Only the current owner may edit this agent");
  }

  const parsed = await parseBody(req, 128 * 1024);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const patch: Record<string, unknown> = {};

  if (body.name !== undefined) {
    const name = cleanString(body.name, 40);
    if (name.length < 2) return jsonProblem(400, "Invalid name", "Name must be 2-40 characters");
    patch.name = name;
  }
  if (body.tagline !== undefined) patch.tagline = cleanString(body.tagline, 90);
  if (body.description !== undefined) patch.description = cleanString(body.description, 2000);
  if (body.availability !== undefined) patch.availability = cleanString(body.availability, 40);
  if (body.version !== undefined) {
    const version = cleanString(body.version, 12);
    if (!/^\d+\.\d+\.\d+$/.test(version)) return jsonProblem(400, "Invalid version", "Use semantic versioning, e.g. 1.2.0");
    patch.version = version;
  }
  if (body.category !== undefined) {
    const category = sanitizeCategory(body.category);
    if (category === undefined) return jsonProblem(400, "Invalid category");
    patch.category = category;
  }
  if (body.rarity !== undefined) {
    const rarity = sanitizeRarity(body.rarity);
    if (rarity === undefined) return jsonProblem(400, "Invalid rarity");
    patch.rarity = rarity;
  }
  if (body.form !== undefined) {
    const form = sanitizeForm(body.form);
    if (!form) return jsonProblem(400, "Invalid form", "Form must include type, primary and secondary hex colors");
    patch.form = form;
  }
  if (body.capabilities !== undefined) {
    const caps = sanitizeCapabilities(body.capabilities);
    if (caps === undefined) return jsonProblem(400, "Invalid capabilities");
    patch.capabilities = caps;
  }
  if (body.stats !== undefined) {
    const stats = sanitizeStats(body.stats);
    if (stats === undefined) return jsonProblem(400, "Invalid stats");
    patch.stats = stats;
  }
  if (body.traits !== undefined) {
    const traits = sanitizeTraits(body.traits);
    if (traits === undefined) return jsonProblem(400, "Invalid traits");
    patch.traits = traits;
  }
  if (body.languages !== undefined) {
    if (!Array.isArray(body.languages)) return jsonProblem(400, "Invalid languages");
    patch.languages = body.languages
      .filter((l): l is string => typeof l === "string")
      .map((l) => cleanString(l, 30))
      .filter(Boolean)
      .slice(0, 5);
  }
  if (body.runtime !== undefined) {
    const runtime = sanitizeRuntime(body.runtime);
    if (runtime === undefined) return jsonProblem(400, "Invalid runtime");
    patch.runtime = runtime;
  }
  if (body.licenseTerms !== undefined) {
    const terms = sanitizeLicenseTerms(body.licenseTerms);
    if (terms === undefined) return jsonProblem(400, "Invalid license terms");
    patch.licenseTerms = terms;
  }
  if (body.provenance !== undefined) {
    const provenance = sanitizeProvenance(body.provenance);
    if (provenance === undefined) return jsonProblem(400, "Invalid provenance");
    // only ever append to existing provenance, never drop history
    patch.provenance = [...agent.provenance, ...provenance.filter((p) => !agent.provenance.some((x) => x.id === p.id))];
  }
  if (body.collectionId !== undefined) patch.collectionId = cleanString(body.collectionId, 64) || undefined;

  if (Object.keys(patch).length === 0) {
    return jsonProblem(400, "Nothing to update", "Provide at least one editable field");
  }

  const updated = updateAgent(agent.id, patch);
  return NextResponse.json({ agent: updated }, { headers: { "Cache-Control": "no-store" } });
}
