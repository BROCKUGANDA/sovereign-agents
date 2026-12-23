import { NextResponse } from "next/server";
import { acceptOffer, addAudit, cancelListing, createTx, db, deployAgent, getAgentById, getListing, getTxs, mintAgent, purchaseListing, transferAgent } from "@/lib/db";
import { CONTRACTS, CHAIN_IDS, METAVERSE_REGIONS, chainById } from "@/lib/catalog";
import { cleanString, jsonProblem, ok, parseBody, getSession } from "@/lib/api-utils";
import { isAddress, sanitizeText } from "@/lib/security";
import type { TxRecord } from "@/lib/types";

export const dynamic = "force-dynamic";

const TX_KINDS = [
  "mint",
  "list",
  "buy",
  "accept-offer",
  "deploy",
  "transfer",
  "cancel-listing",
  "approve",
  "license-issue",
] as const;

/** GET /api/tx — recent transactions (newest first). */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawLimit = Number(searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 200) : 50;
  const session = getSession(req);
  let txs = getTxs();
  if (searchParams.get("mine") === "1" && session) {
    txs = txs.filter((t) => t.from.toLowerCase() === session.address.toLowerCase());
  }
  return ok({ txs: txs.slice(0, limit) });
}

function sanitizeSummary(v: unknown): { label: string; value: string }[] | undefined {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return undefined;
  const out: { label: string; value: string }[] = [];
  for (const item of v.slice(0, 12)) {
    if (!item || typeof item !== "object") return undefined;
    const s = item as Record<string, unknown>;
    if (typeof s.label !== "string" || typeof s.value !== "string") return undefined;
    out.push({ label: sanitizeText(s.label, 60), value: sanitizeText(s.value, 200) });
  }
  return out;
}

function failTx(tx: TxRecord, title: string, detail?: string): Response {
  tx.status = "failed";
  return jsonProblem(409, title, detail);
}

/**
 * Central transaction dispatcher (simulated chain).
 * The connected wallet session is the only actor — payload.actor is ignored.
 * Ownership and listing-state preconditions are enforced server-side before
 * any domain mutation runs.
 */
export async function POST(req: Request) {
  const parsed = await parseBody(req, 128 * 1024);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;

  const kind = body.kind;
  if (typeof kind !== "string" || !(TX_KINDS as readonly string[]).includes(kind)) {
    return jsonProblem(400, "Invalid transaction kind", `kind must be one of: ${TX_KINDS.join(", ")}`);
  }

  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before signing a transaction");
  const actor = session.address;

  const title = cleanString(body.title, 140) || `Transaction · ${kind}`;
  const summary = sanitizeSummary(body.summary);
  if (summary === undefined) return jsonProblem(400, "Invalid summary", "summary must be an array of { label, value }");

  const valueEth = body.valueEth === undefined ? 0 : body.valueEth;
  if (typeof valueEth !== "number" || !Number.isFinite(valueEth) || valueEth < 0 || valueEth > 100_000) {
    return jsonProblem(400, "Invalid value", "valueEth must be a number between 0 and 100000");
  }

  const chainId = typeof body.chainId === "number" && CHAIN_IDS.includes(body.chainId) ? body.chainId : session.chainId;
  const payload = body.payload && typeof body.payload === "object" && !Array.isArray(body.payload) ? (body.payload as Record<string, unknown>) : {};

  const baseTx = {
    kind,
    title,
    from: actor,
    chainId,
    valueEth,
    summary,
  };

  switch (kind) {
    case "mint": {
      if (db.mintingPaused) return jsonProblem(409, "Minting paused", "Minting is temporarily suspended by the platform administrator");
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return jsonProblem(404, "Agent not found");
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return jsonProblem(403, "Not the owner", "Connect the wallet that owns this draft");
      }
      if (agent.status !== "draft") return jsonProblem(409, "Already minted", "This agent is already minted");
      const chain = chainById(chainId);
      const tx = createTx({
        ...baseTx,
        to: CONTRACTS.identity,
        summary: [
          { label: "Operation", value: `Mint ${agent.name}` },
          { label: "Standard", value: "ERC-721 · Sovereign Identity" },
          { label: "Royalty", value: `${agent.royaltyBps / 100}% (ERC-2981)` },
          { label: "Network", value: chain.name },
        ],
      });
      const minted = mintAgent(agent.id, { txHash: tx.hash, chainId });
      if (!minted) return failTx(tx, "Mint failed", "The agent could not be minted");
      addAudit({ actor, action: "Agent minted", target: `${agent.name} · token #${minted.tokenId}`, category: "contracts", severity: "info" });
      return NextResponse.json({ tx }, { headers: { "Cache-Control": "no-store" } });
    }

    case "list": {
      // The listing itself is created by the client via POST /api/marketplace/listings
      // after this tx confirms; preconditions are still verified here.
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return jsonProblem(404, "Agent not found");
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return jsonProblem(403, "Not the owner", "Only the owner can list this agent");
      }
      if (agent.status === "draft") return jsonProblem(409, "Mint first", "Draft agents cannot be listed");
      if (db.listings.some((l) => l.agentId === agent.id && l.status === "active")) {
        return jsonProblem(409, "Already listed", "This agent already has an active listing");
      }
      const tx = createTx({
        ...baseTx,
        to: CONTRACTS.marketplace,
        summary: [
          { label: "Operation", value: title },
          { label: "Contract", value: "Sovereign Exchange" },
          ...summary,
        ],
      });
      return NextResponse.json({ tx }, { headers: { "Cache-Control": "no-store" } });
    }

    case "buy": {
      const listingId = typeof payload.listingId === "string" ? payload.listingId : "";
      const listing = getListing(listingId);
      if (!listing) return jsonProblem(404, "Listing not found");
      if (listing.status !== "active") return jsonProblem(409, "Listing is no longer active");
      if (listing.seller.toLowerCase() === actor.toLowerCase()) {
        return jsonProblem(409, "Own listing", "You cannot buy your own listing");
      }
      if (listing.type === "auction" && listing.endsAt && new Date(listing.endsAt).getTime() > Date.now()) {
        return jsonProblem(409, "Auction still open", "Place a bid — the auction can only be settled after it ends");
      }
      const agent = getAgentById(listing.agentId);
      if (!agent) return jsonProblem(404, "Agent not found");
      const price = listing.type === "auction" ? listing.topOfferEth ?? listing.priceEth : listing.priceEth;
      if (price > db.demoBalanceEth) {
        return jsonProblem(400, "Insufficient balance", `This purchase costs ${price} ETH but the wallet holds ${db.demoBalanceEth} ETH`);
      }
      const royalty = (price * agent.royaltyBps) / 10000;
      const fee = (price * db.platformFeeBps) / 10000;
      const tx = createTx({
        ...baseTx,
        to: CONTRACTS.marketplace,
        valueEth: price,
        summary: [
          { label: "Operation", value: `Purchase ${agent.name}` },
          { label: "Price", value: `${price} ETH` },
          { label: "Creator royalty", value: `${royalty.toFixed(3)} ETH (ERC-2981)` },
          { label: "Platform fee", value: `${(fee).toFixed(3)} ETH (${db.platformFeeBps / 100}%)` },
        ],
      });
      const purchase = purchaseListing(listing.id, actor, tx.hash);
      if (!purchase) return failTx(tx, "Purchase failed", "The listing could not be settled");
      addAudit({ actor, action: "Agent purchased", target: `${agent.name} for ${price} ETH`, category: "marketplace", severity: "info" });
      return NextResponse.json({ tx }, { headers: { "Cache-Control": "no-store" } });
    }

    case "accept-offer": {
      const offerId = typeof payload.offerId === "string" ? payload.offerId : "";
      if (!offerId) return jsonProblem(400, "Invalid offer", "offerId is required");
      // find the listing that owns this offer
      const listing = db.listings.find((l) => (l.offers ?? []).some((o) => o.id === offerId));
      if (!listing) return jsonProblem(404, "Offer not found");
      if (listing.status !== "active") return jsonProblem(409, "Listing is no longer active");
      if (listing.seller.toLowerCase() !== actor.toLowerCase()) {
        return jsonProblem(403, "Not the seller", "Only the listing seller can accept an offer");
      }
      const tx = createTx({ ...baseTx, to: CONTRACTS.marketplace, valueEth: 0 });
      const accepted = acceptOffer(offerId, tx.hash);
      if (!accepted) return failTx(tx, "Offer could not be accepted", "The offer is no longer active");
      addAudit({ actor, action: "Offer accepted", target: `${accepted.agent.name} for ${accepted.offer.amountEth} ETH`, category: "marketplace", severity: "info" });
      return NextResponse.json({ tx }, { headers: { "Cache-Control": "no-store" } });
    }

    case "deploy": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const platformId = typeof payload.platformId === "string" ? payload.platformId : "";
      const agent = getAgentById(agentId);
      if (!agent) return jsonProblem(404, "Agent not found");
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return jsonProblem(403, "Not the owner", "Only the owner can deploy this agent");
      }
      if (agent.status === "draft") return jsonProblem(409, "Mint first", "Mint the agent before deploying");
      const platform = db.platforms.find((p) => p.id === platformId);
      if (!platform) return jsonProblem(404, "Platform not found");
      if (platform.status === "coming") return jsonProblem(409, "Platform not available", `${platform.name} adapter is not yet certified`);
      const region = cleanString(payload.region, 60) || METAVERSE_REGIONS[0];
      const land = cleanString(payload.land, 60) || undefined;
      const tx = createTx({
        ...baseTx,
        to: "metaverse-gateway",
        summary: [
          { label: "Operation", value: title },
          { label: "Gateway", value: "Metaverse Deployment Network" },
          ...summary,
        ],
      });
      const deployment = deployAgent({ agentId, platformId, region, land, txHash: tx.hash });
      if (!deployment) return failTx(tx, "Deployment failed", "The platform adapter rejected the deployment");
      addAudit({ actor, action: "Agent deployed", target: `${agent.name} → ${platform.name} · ${region}`, category: "system", severity: "info" });
      return NextResponse.json({ tx }, { headers: { "Cache-Control": "no-store" } });
    }

    case "transfer": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const to = payload.to;
      const agent = getAgentById(agentId);
      if (!agent) return jsonProblem(404, "Agent not found");
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return jsonProblem(403, "Not the owner", "Only the owner can transfer this agent");
      }
      if (!isAddress(to)) return jsonProblem(400, "Invalid recipient", "to must be a 0x address");
      if (to.toLowerCase() === agent.owner.toLowerCase()) {
        return jsonProblem(400, "Invalid recipient", "The recipient already owns this agent");
      }
      if (db.listings.some((l) => l.agentId === agent.id && l.status === "active")) {
        return jsonProblem(409, "Agent is listed", "Cancel the active listing before transferring");
      }
      const tx = createTx({
        ...baseTx,
        to: CONTRACTS.identity,
        valueEth: 0,
        summary: [{ label: "Operation", value: "Transfer NFT ownership" }, ...summary],
      });
      const transferred = transferAgent(agentId, to, tx.hash);
      if (!transferred) return failTx(tx, "Transfer failed");
      addAudit({ actor, action: "Agent transferred", target: `${agent.name} → ${to.slice(0, 10)}…`, category: "contracts", severity: "warn" });
      return NextResponse.json({ tx }, { headers: { "Cache-Control": "no-store" } });
    }

    case "cancel-listing": {
      const listingId = typeof payload.listingId === "string" ? payload.listingId : "";
      const listing = getListing(listingId);
      if (!listing) return jsonProblem(404, "Listing not found");
      if (listing.status !== "active") return jsonProblem(409, "Listing is not active");
      if (listing.seller.toLowerCase() !== actor.toLowerCase()) {
        return jsonProblem(403, "Not the seller", "Only the seller can cancel this listing");
      }
      const tx = createTx({ ...baseTx, to: CONTRACTS.marketplace, valueEth: 0 });
      const cancelled = cancelListing(listingId, tx.hash);
      if (!cancelled) return failTx(tx, "Cancel failed");
      addAudit({ actor, action: "Listing cancelled", target: listingId, category: "marketplace", severity: "info" });
      return NextResponse.json({ tx }, { headers: { "Cache-Control": "no-store" } });
    }

    case "approve": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return jsonProblem(404, "Agent not found");
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return jsonProblem(403, "Not the owner", "Only the owner can approve operators");
      }
      const contract = isAddress(payload.contract) ? payload.contract : CONTRACTS.marketplace;
      const tx = createTx({
        ...baseTx,
        to: contract,
        valueEth: 0,
        summary: [{ label: "Operation", value: "Approve operator" }, ...summary],
      });
      addAudit({ actor, action: "Operator approved", target: `${agent.name} → ${contract.slice(0, 10)}…`, category: "contracts", severity: "warn" });
      return NextResponse.json({ tx }, { headers: { "Cache-Control": "no-store" } });
    }

    case "license-issue": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return jsonProblem(404, "Agent not found");
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return jsonProblem(403, "Not the owner", "Only the owner can issue licenses");
      }
      const tx = createTx({ ...baseTx, to: CONTRACTS.license, valueEth: 0 });
      addAudit({ actor, action: "License issued", target: agent.name, category: "contracts", severity: "info" });
      return NextResponse.json({ tx }, { headers: { "Cache-Control": "no-store" } });
    }

    default:
      return jsonProblem(400, "Invalid transaction kind");
  }
}
