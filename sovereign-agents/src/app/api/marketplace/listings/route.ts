import { NextResponse } from "next/server";
import { createListing, db, getListing, getListings } from "@/lib/db";
import { cleanString, jsonProblem, ok, parseWithSchema, requireAddress, getSession } from "@/lib/api-utils";
import { listingCreateSchema } from "@/lib/schemas";
import { MAX_ETH } from "@/lib/db";
import { verifyListingOrder } from "@/lib/chain/orders";
import type { SignedListingOrder } from "@/lib/types";
import { isDeployed } from "@/lib/chain/server";

export const dynamic = "force-dynamic";

const LISTING_STATUSES = ["active", "sold", "cancelled", "expired"];

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") ?? "active";
  const seller = searchParams.get("seller");
  if (status !== "all" && !LISTING_STATUSES.includes(status)) {
    return jsonProblem(400, "Invalid status", `status must be one of: all, ${LISTING_STATUSES.join(", ")}`);
  }
  let listings = getListings();
  if (status !== "all") listings = listings.filter((l) => l.status === status);
  if (seller) listings = listings.filter((l) => l.seller.toLowerCase() === seller.toLowerCase());
  return ok({ listings });
}

export async function POST(req: Request) {
  const parsed = await parseWithSchema(req, listingCreateSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body as Record<string, unknown>;

  const agentId = typeof body.agentId === "string" ? body.agentId : "";
  if (!agentId) return jsonProblem(400, "agentId required");

  const priceEth = typeof body.priceEth === "number" ? body.priceEth : Number(body.priceEth);
  if (!Number.isFinite(priceEth) || priceEth <= 0 || priceEth > MAX_ETH) {
    return jsonProblem(400, "Invalid price", `priceEth must be a number between 0 and ${MAX_ETH}`);
  }

  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) return jsonProblem(404, "Agent not found");
  if (agent.status === "draft") return jsonProblem(409, "Cannot list a draft", "Mint the agent first");

  // Seller is always the authenticated wallet; an explicit seller may only match it.
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before creating a listing");
  if (body.seller !== undefined) {
    const seller = requireAddress(body.seller);
    if (!seller.ok) return seller.response;
    if (seller.address.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the seller", "The seller must be the connected wallet");
    }
  }
  if (agent.owner.toLowerCase() !== session.address.toLowerCase()) {
    return jsonProblem(403, "Not the owner", "Only the owner can list this agent");
  }
  if (getListings().some((l) => l.agentId === agentId && l.status === "active")) {
    return jsonProblem(409, "Already listed", "This agent already has an active listing");
  }
  if (db.bundles?.some((b) => b.status === "active" && b.items.some((i) => i.agentId === agentId))) {
    return jsonProblem(409, "In an active bundle", "This agent is already part of an active bundle");
  }
  if (body.type !== undefined && body.type !== "fixed" && body.type !== "auction") {
    return jsonProblem(400, "Invalid listing type", "type must be fixed or auction");
  }
  const txHash = typeof body.txHash === "string" ? cleanString(body.txHash, 80) || undefined : undefined;

  // Signed EIP-712 sell order (required for fixed-price listings on a deployed chain)
  let order: SignedListingOrder | undefined;
  if (body.type !== "auction" && agent.tokenId && isDeployed()) {
    const verified = await verifyListingOrder({
      order: body.order,
      expectedSeller: session.address,
      expectedTokenId: String(agent.tokenId),
      expectedPriceEth: priceEth,
    });
    if (!verified.ok || !verified.order) {
      return jsonProblem(400, "Invalid signed order", verified.error ?? "The EIP-712 sell order could not be verified");
    }
    order = verified.order;
  }

  const listing = createListing({
    agentId,
    seller: session.address,
    type: body.type === "auction" ? "auction" : "fixed",
    priceEth,
    txHash,
  });
  if (!listing) return jsonProblem(400, "Listing creation failed");
  listing.order = order;
  const stored = getListing(listing.id) ?? listing;
  return NextResponse.json({ listing: stored }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
