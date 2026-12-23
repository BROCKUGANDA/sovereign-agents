import { NextResponse } from "next/server";
import { addAudit, createBundle, db, getAgentById, getBundles } from "@/lib/db";
import { getSession, jsonProblem, ok, parseWithSchema } from "@/lib/api-utils";
import { bundleCreateSchema } from "@/lib/schemas";
import { verifyListingOrder } from "@/lib/chain/orders";
import { isDeployed } from "@/lib/chain/server";
import type { BundleItem } from "@/lib/types";

export const dynamic = "force-dynamic";

/** GET /api/marketplace/bundles — list bundles. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") ?? "active";
  const seller = searchParams.get("seller");
  let bundles = getBundles();
  if (status !== "all") bundles = bundles.filter((b) => b.status === status);
  if (seller) bundles = bundles.filter((b) => b.seller.toLowerCase() === seller.toLowerCase());
  const agentNames: Record<string, string> = {};
  for (const b of bundles) {
    for (const item of b.items) {
      const a = getAgentById(item.agentId);
      if (a) agentNames[a.id] = a.name;
    }
  }
  return ok({ bundles, agentNames });
}

/**
 * POST /api/marketplace/bundles
 * Create a bundle of 2–10 agents owned by the connected wallet. Each item must
 * carry an EIP-712 sell order when the chain is deployed; every item settles
 * through its own on-chain fillOrder, so no bundle discount is fabricated off-chain.
 */
export async function POST(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before creating a bundle");

  const parsed = await parseWithSchema(req, bundleCreateSchema, 128 * 1024);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const seen = new Set<string>();
  const items: BundleItem[] = [];
  for (const raw of body.items) {
    if (seen.has(raw.agentId)) return jsonProblem(400, "Duplicate agent", "A bundle cannot contain the same agent twice");
    seen.add(raw.agentId);
    const agent = getAgentById(raw.agentId);
    if (!agent) return jsonProblem(404, "Agent not found", raw.agentId);
    if (agent.status === "draft") return jsonProblem(409, "Cannot bundle a draft", "Mint every agent before bundling it");
    if (agent.owner.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the owner", `Only the owner can bundle ${agent.name}`);
    }
    if (db.listings.some((l) => l.agentId === agent.id && l.status === "active")) {
      return jsonProblem(409, "Already listed", `${agent.name} already has an active listing`);
    }
    if (db.bundles.some((b) => b.status === "active" && b.items.some((i) => i.agentId === agent.id))) {
      return jsonProblem(409, "Already bundled", `${agent.name} is already in an active bundle`);
    }
    let order = raw.order;
    if (isDeployed()) {
      if (!agent.tokenId) return jsonProblem(409, "No token id", `${agent.name} has not been minted on-chain`);
      const verified = await verifyListingOrder({
        order: raw.order,
        expectedSeller: session.address,
        expectedTokenId: String(agent.tokenId),
        expectedPriceEth: raw.priceEth,
      });
      if (!verified.ok || !verified.order) {
        return jsonProblem(400, "Invalid signed order", `${agent.name}: ${verified.error ?? "the EIP-712 sell order could not be verified"}`);
      }
      order = verified.order;
    }
    items.push({ agentId: agent.id, priceEth: raw.priceEth, order });
  }

  const bundle = createBundle({
    seller: session.address,
    name: body.name,
    description: body.description,
    items,
  });
  if (!bundle) return jsonProblem(400, "Bundle creation failed", "The bundle could not be created from the supplied items");
  addAudit({ actor: session.address, action: "Bundle created", target: `${bundle.name} · ${bundle.items.length} agents`, category: "marketplace", severity: "info" });
  return NextResponse.json({ bundle }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
