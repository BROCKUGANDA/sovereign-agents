import { NextResponse } from "next/server";
import { createAgentDraft, getAgents } from "@/lib/db";
import {
  cleanString,
  cleanNumber,
  getSession,
  jsonProblem,
  parseBody,
  sanitizeCapabilities,
  sanitizeCategory,
  sanitizeForm,
  sanitizeLicenseTerms,
  sanitizeRarity,
  sanitizeRuntime,
  sanitizeStats,
  sanitizeTraits,
  ok,
} from "@/lib/api-utils";
import { PLATFORM } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const owner = searchParams.get("owner");
  const status = searchParams.get("status");
  const q = searchParams.get("q")?.toLowerCase().slice(0, 80);
  let agents = getAgents();
  if (owner) agents = agents.filter((a) => a.owner.toLowerCase() === owner.toLowerCase());
  if (status) agents = agents.filter((a) => a.status === status);
  if (q) agents = agents.filter((a) => a.name.toLowerCase().includes(q) || a.tagline.toLowerCase().includes(q));
  return ok({ agents });
}

/**
 * Create a draft agent. Only whitelisted fields are accepted; status,
 * tokenId, provenance, mint fields and views/favorites are always
 * server-owned and cannot be set by callers.
 */
export async function POST(req: Request) {
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const name = cleanString(body.name, 40);
  if (name.length < 2) return jsonProblem(400, "Invalid name", "Name must be 2-40 characters");

  const category = body.category === undefined ? "assistant" : sanitizeCategory(body.category);
  if (category === undefined) return jsonProblem(400, "Invalid category", "Unknown agent category");

  const royaltyBps = body.royaltyBps === undefined ? PLATFORM.defaultRoyaltyBps : cleanNumber(body.royaltyBps, 0, PLATFORM.maxRoyaltyBps);
  if (royaltyBps === undefined) {
    return jsonProblem(400, "Invalid royalty", `Royalty must be between 0 and ${PLATFORM.maxRoyaltyBps} bps (0-10%)`);
  }

  const form = body.form === undefined ? undefined : sanitizeForm(body.form);
  if (body.form !== undefined && !form) return jsonProblem(400, "Invalid form", "Form must include type, primary and secondary hex colors");

  const capabilities = body.capabilities === undefined ? [] : sanitizeCapabilities(body.capabilities);
  if (body.capabilities !== undefined && capabilities === undefined) {
    return jsonProblem(400, "Invalid capabilities", "Capabilities must be an array of known capability ids");
  }

  const stats = body.stats === undefined ? undefined : sanitizeStats(body.stats);
  if (body.stats !== undefined && stats === undefined) return jsonProblem(400, "Invalid stats", "Stats must include 5 numeric values 0-100");

  const traits = body.traits === undefined ? undefined : sanitizeTraits(body.traits);
  if (body.traits !== undefined && traits === undefined) return jsonProblem(400, "Invalid traits", "Each trait needs a label and 0-100 value");

  const runtime = body.runtime === undefined ? undefined : sanitizeRuntime(body.runtime);
  if (body.runtime !== undefined && runtime === undefined) {
    return jsonProblem(400, "Invalid runtime", "Runtime needs a known provider and an https endpoint if provided");
  }

  const licenseTerms = body.licenseTerms === undefined ? undefined : sanitizeLicenseTerms(body.licenseTerms);
  if (body.licenseTerms !== undefined && licenseTerms === undefined) return jsonProblem(400, "Invalid license terms");

  const rarity = body.rarity === undefined ? undefined : sanitizeRarity(body.rarity);
  if (body.rarity !== undefined && rarity === undefined) return jsonProblem(400, "Invalid rarity");

  const languages = Array.isArray(body.languages)
    ? body.languages.filter((l): l is string => typeof l === "string").map((l) => cleanString(l, 30)).filter(Boolean).slice(0, 5)
    : undefined;

  const collectionId = body.collectionId === undefined ? undefined : cleanString(body.collectionId, 64) || undefined;

  const creatorId = cleanString(body.creatorId, 64) || "cr-local";
  // Drafts are owned by the signed-in wallet; an address in the body is ignored.
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before forging an agent");

  const agent = createAgentDraft({
    name,
    tagline: cleanString(body.tagline, 90),
    description: cleanString(body.description, 2000),
    category,
    creatorId,
    form,
    capabilities,
    traits,
    stats,
    languages,
    availability: cleanString(body.availability, 40) || undefined,
    runtime,
    royaltyBps,
    licenseTerms,
    rarity,
    collectionId,
    owner: session.address,
  });

  return NextResponse.json({ agent }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
