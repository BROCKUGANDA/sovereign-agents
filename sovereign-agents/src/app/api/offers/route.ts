import { NextResponse } from "next/server";
import { db, getListing, getOffers, makeOffer, resolveOffer } from "@/lib/db";
import { cleanString, jsonProblem, ok, parseBody, getSession } from "@/lib/api-utils";
import { isId, isPositiveNumber } from "@/lib/security";
import type { Offer } from "@/lib/types";
import { getAddress } from "viem";
import { abiOf, contractAddress, decodeFirstEvent, isDeployed, verifyReceipt } from "@/lib/chain/server";

export const dynamic = "force-dynamic";

const OFFER_STATUSES: Offer["status"][] = ["active", "accepted", "declined", "cancelled"];

/**
 * Offers on listings — GET ?listingId=&status=, POST make, PATCH resolve.
 * Offers created through this API are stored in `db.offers` AND mirrored
 * inline on the listing; offers created before the offer table existed live
 * inline only. The GET merges both, de-duplicated by id.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const listingId = searchParams.get("listingId") ?? undefined;
  const rawStatus = searchParams.get("status") ?? "active";
  if (!OFFER_STATUSES.includes(rawStatus as Offer["status"])) {
    return jsonProblem(400, "Invalid status", `status must be one of: ${OFFER_STATUSES.join(", ")}`);
  }
  const status = rawStatus as Offer["status"];
  const stored = getOffers(listingId, status);
  const seen = new Set(stored.map((o) => o.id));
  const merged: Offer[] = [...stored];
  const listings = listingId ? [getListing(listingId)].filter((l): l is NonNullable<typeof l> => !!l) : db.listings;
  for (const l of listings) {
    for (const o of l.offers ?? []) {
      if (o.status === status && !seen.has(o.id)) {
        merged.push(o);
        seen.add(o.id);
      }
    }
  }
  merged.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  return ok({ offers: merged });
}

export async function POST(req: Request) {
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;
  const { listingId, amountEth, message, expiresInDays } = body;
  if (!isId(listingId)) return jsonProblem(400, "Invalid listing id");
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before making an offer");
  if (!isPositiveNumber(amountEth) || amountEth > 10_000) {
    return jsonProblem(400, "Invalid amount", "Offer must be between 0 and 10000 ETH");
  }
  const listing = getListing(listingId);
  if (!listing) return jsonProblem(404, "Listing not found");
  if (listing.status !== "active") return jsonProblem(409, "Listing is not active");
  if (listing.seller.toLowerCase() === session.address.toLowerCase()) {
    return jsonProblem(409, "Own listing", "You cannot make an offer on your own listing");
  }
  if (listing.type === "auction") {
    const min = (listing.topOfferEth ?? listing.priceEth) + 0.05;
    if (amountEth < min) return jsonProblem(400, "Bid too low", `Minimum bid is ${min} ETH`);
  }
  const offer = makeOffer({
    listingId,
    from: session.address,
    amountEth: Math.round(amountEth * 1000) / 1000,
    message: cleanString(message, 300) || undefined,
    expiresInDays: typeof expiresInDays === "number" && expiresInDays >= 1 && expiresInDays <= 30 ? expiresInDays : undefined,
  });
  if (!offer) return jsonProblem(409, "Offer rejected");
  return NextResponse.json({ offer }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: Request) {
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { id, action } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid offer id");
  if (action !== "accept" && action !== "decline" && action !== "cancel") {
    return jsonProblem(400, "Invalid action", "Use accept, decline or cancel");
  }
  const offer =
    getOffers(undefined, "active").find((o) => o.id === id) ??
    db.listings.flatMap((l) => l.offers ?? []).find((o) => o.id === id && o.status === "active");
  if (!offer) return jsonProblem(404, "Offer not found or not active");
  const listing = getListing(offer.listingId);
  if (!listing) return jsonProblem(404, "Listing not found");
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before resolving an offer");
  if (action === "accept" || action === "decline") {
    if (listing.seller.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the seller", "Only the listing seller can accept or decline an offer");
    }
  } else if (offer.from.toLowerCase() !== session.address.toLowerCase()) {
    return jsonProblem(403, "Not the offerer", "Only the offerer can cancel their offer");
  }

  if (action === "accept") {
    const agent = db.agents.find((a) => a.id === listing.agentId);
    const txHash = typeof parsed.body.txHash === "string" ? parsed.body.txHash.trim() : "";
    if (agent?.tokenId && isDeployed()) {
      // Acceptance settles by transferring the ERC-721 on-chain: verify the receipt first.
      if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
        return jsonProblem(400, "On-chain transfer required", "Broadcast the ERC-721 transfer to the offerer, then send its txHash");
      }
      try {
        const receipt = await verifyReceipt(txHash, { from: session.address, to: contractAddress("identity") });
        const ev = decodeFirstEvent<{ to: string; tokenId: bigint }>(receipt.logs, contractAddress("identity"), abiOf("AgentIdentityNFT"), "Transfer");
        if (!ev || String(ev.args.tokenId) !== String(agent.tokenId) || getAddress(ev.args.to as string).toLowerCase() !== offer.from.toLowerCase()) {
          return jsonProblem(400, "Transfer mismatch", "The transaction did not transfer this agent to the offerer");
        }
      } catch (e) {
        return jsonProblem(400, "Transfer not verified", e instanceof Error ? e.message : "Receipt verification failed");
      }
    }
  }

  const resolved = resolveOffer(id, action);
  if (!resolved) return jsonProblem(409, "Offer could not be resolved");
  return ok({ offer: resolved });
}
