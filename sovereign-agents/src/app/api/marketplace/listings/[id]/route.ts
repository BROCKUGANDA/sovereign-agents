import { NextResponse } from "next/server";
import { addAudit, getListing, getAgentById, placeOffer, declineOffer, cancelListing } from "@/lib/db";
import { cleanString, jsonProblem, ok, parseBody, getSession, requireAdmin } from "@/lib/api-utils";
import { minimumAuctionBid } from "@/lib/marketplace-math";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = getListing(id);
  if (!listing) return jsonProblem(404, "Listing not found");
  return ok({ listing });
}

/**
 * Act on a listing:
 *  - action=offer   { amountEth, message? }  — actor is the connected wallet
 *  - action=decline { offerId }              — seller only
 *  - action=cancel                           — seller only
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = getListing(id);
  if (!listing) return jsonProblem(404, "Listing not found");

  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const session = getSession(req);

  if (body.action === "offer") {
    if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before making an offer");
    const amountEth = typeof body.amountEth === "number" ? body.amountEth : Number(body.amountEth);
    if (!Number.isFinite(amountEth) || amountEth <= 0 || amountEth > 100_000) {
      return jsonProblem(400, "Invalid amount", "amountEth must be between 0 and 100000");
    }
    if (body.from !== undefined && (typeof body.from !== "string" || body.from.toLowerCase() !== session.address.toLowerCase())) {
      return jsonProblem(403, "Not the offerer", "Offers are signed by the connected wallet");
    }
    if (listing.status !== "active") return jsonProblem(409, "Listing is not active");
    if (listing.type === "auction" && listing.endsAt && new Date(listing.endsAt).getTime() <= Date.now()) {
      return jsonProblem(409, "Auction ended", "The auction window is closed");
    }
    if (listing.type === "auction") {
      const min = listing.auctionId
        ? minimumAuctionBid(listing.topOfferEth ?? 0, listing.priceEth)
        : (listing.topOfferEth ?? listing.priceEth) + 0.05;
      if (amountEth < min) return jsonProblem(400, "Bid too low", `Minimum bid is ${min} ETH`);
    }
    const offer = placeOffer(id, session.address, amountEth, cleanString(body.message, 300) || undefined);
    if (!offer) return jsonProblem(409, "Offer rejected", "The listing is closed or the offer is invalid");
    return NextResponse.json({ offer }, { status: 201, headers: { "Cache-Control": "no-store" } });
  }

  if (body.action === "decline") {
    if (!session) return jsonProblem(401, "Wallet required");
    if (listing.seller.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the seller", "Only the listing seller can decline offers");
    }
    if (typeof body.offerId !== "string" || !body.offerId) return jsonProblem(400, "offerId required");
    const offer = declineOffer(body.offerId);
    if (!offer) return jsonProblem(404, "Offer not found or not active");
    return ok({ offer });
  }

  if (body.action === "cancel") {
    if (!session) return jsonProblem(401, "Wallet required");
    if (listing.seller.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the seller", "Only the listing seller can cancel it");
    }
    const cancelled = cancelListing(id);
    if (!cancelled) return jsonProblem(409, "Listing is not active");
    return ok({ listing: cancelled });
  }

  if (body.action === "accept") {
    if (!session) return jsonProblem(401, "Wallet required");
    if (listing.seller.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the seller", "Only the listing seller can accept an offer");
    }
    return jsonProblem(400, "Use /api/tx", "Accept an offer through POST /api/tx with kind=accept-offer");
  }

  return jsonProblem(400, "Unknown action", "Use action=offer, decline or cancel");
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = getListing(id);
  if (!listing) return jsonProblem(404, "Listing not found");
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required");
  const isSeller = listing.seller.toLowerCase() === session.address.toLowerCase();
  const admin = isSeller ? null : requireAdmin(req, "operator");
  if (!isSeller) {
    if (!admin || !admin.ok) return jsonProblem(403, "Not the seller", "Only the listing seller or an administrator can cancel it");
  }
  const agent = getAgentById(listing.agentId);
  const cancelled = cancelListing(id);
  if (!cancelled) return jsonProblem(409, "Listing is not active");
  if (!isSeller && admin && admin.ok) {
    addAudit({
      actor: admin.address,
      action: "Listing cancelled by administrator",
      target: `${agent?.name ?? listing.agentId} · ${listing.id}`,
      category: "marketplace",
      severity: "warn",
    });
  }
  return ok({ listing: cancelled, agentId: agent?.id, cancelledBy: isSeller ? "seller" : "admin" });
}
