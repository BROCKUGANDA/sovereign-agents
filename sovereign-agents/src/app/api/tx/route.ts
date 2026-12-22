import { NextResponse } from "next/server";
import {
  acceptOffer,
  adjustBalance,
  cancelListing,
  createTx,
  db,
  deployAgent,
  getAgent,
  mintAgent,
  purchaseListing,
  transferAgent,
} from "@/lib/db";
import { CONTRACTS, chainById } from "@/lib/catalog";

/**
 * Central transaction dispatcher (simulated chain).
 * Executes the domain mutation immediately and returns a TxRecord that
 * the client polls through /api/tx/[hash] for the confirmation lifecycle.
 */
export async function POST(req: Request) {
  const body = await req.json();
  const kind: string = body.kind;
  const actor: string = body.payload?.actor ?? db.wallet?.address;
  if (!actor) return NextResponse.json({ error: "connect a wallet first" }, { status: 401 });

  const summary: { label: string; value: string }[] = body.summary ?? [];
  const txInput = {
    kind,
    title: body.title ?? kind,
    from: actor,
    chainId: body.chainId ?? 1,
    valueEth: body.valueEth ?? 0,
    summary,
  };

  switch (kind) {
    case "mint": {
      const agent = getAgent(body.payload.agentId);
      if (!agent) return NextResponse.json({ error: "agent not found" }, { status: 404 });
      const chain = chainById(txInput.chainId);
      const tx = createTx({
        ...txInput,
        to: CONTRACTS.identity,
        summary: [
          { label: "Operation", value: `Mint ${agent.name}` },
          { label: "Standard", value: "ERC-721 · Sovereign Identity" },
          { label: "Royalty", value: `${agent.royaltyBps / 100}% (ERC-2981)` },
          { label: "Network", value: chain.name },
        ],
      });
      mintAgent(agent.id, { txHash: tx.hash, chainId: txInput.chainId });
      return NextResponse.json({ tx });
    }
    case "list": {
      const tx = createTx({
        ...txInput,
        to: CONTRACTS.marketplace,
        summary: [
          { label: "Operation", value: body.title ?? "Create listing" },
          { label: "Contract", value: "Sovereign Exchange" },
          ...summary,
        ],
      });
      return NextResponse.json({ tx });
    }
    case "buy": {
      const listing = db.listings.find((l) => l.id === body.payload.listingId);
      if (!listing) return NextResponse.json({ error: "listing not found" }, { status: 404 });
      if (listing.status !== "active") return NextResponse.json({ error: "listing no longer active" }, { status: 400 });
      const agent = getAgent(listing.agentId);
      const price = listing.type === "auction" ? listing.topOfferEth ?? listing.priceEth : listing.priceEth;
      const royalty = (price * (agent?.royaltyBps ?? 0)) / 10000;
      const fee = price * 0.025;
      const tx = createTx({
        ...txInput,
        to: CONTRACTS.marketplace,
        valueEth: price,
        summary: [
          { label: "Operation", value: `Purchase ${agent?.name ?? "agent"}` },
          { label: "Price", value: `${price} ETH` },
          { label: "Creator royalty", value: `${royalty.toFixed(3)} ETH (ERC-2981)` },
          { label: "Platform fee", value: `${fee.toFixed(3)} ETH (2.5%)` },
        ],
      });
      purchaseListing(listing.id, actor, tx.hash);
      return NextResponse.json({ tx });
    }
    case "accept-offer": {
      const tx = createTx({ ...txInput, to: CONTRACTS.marketplace, valueEth: body.valueEth ?? 0 });
      acceptOffer(body.payload.offerId, tx.hash);
      return NextResponse.json({ tx });
    }
    case "deploy": {
      const tx = createTx({
        ...txInput,
        to: "metaverse-gateway",
        summary: [
          { label: "Operation", value: body.title ?? "Deploy agent" },
          { label: "Gateway", value: "Metaverse Deployment Network" },
          ...summary,
        ],
      });
      const deployment = deployAgent({
        agentId: body.payload.agentId,
        platformId: body.payload.platformId,
        region: body.payload.region ?? "Genesis Plaza",
        land: body.payload.land,
        txHash: tx.hash,
      });
      if (!deployment) return NextResponse.json({ error: "deployment failed" }, { status: 400 });
      return NextResponse.json({ tx });
    }
    case "transfer": {
      const tx = createTx({
        ...txInput,
        to: CONTRACTS.identity,
        valueEth: 0,
        summary: [{ label: "Operation", value: "Transfer NFT ownership" }, ...summary],
      });
      transferAgent(body.payload.agentId, body.payload.to, tx.hash);
      return NextResponse.json({ tx });
    }
    case "cancel-listing": {
      const tx = createTx({ ...txInput, to: CONTRACTS.marketplace, valueEth: 0 });
      cancelListing(body.payload.listingId, tx.hash);
      return NextResponse.json({ tx });
    }
    case "approve": {
      const tx = createTx({
        ...txInput,
        to: body.payload.contract ?? CONTRACTS.marketplace,
        valueEth: 0,
        summary: [{ label: "Operation", value: "Approve operator" }, ...summary],
      });
      return NextResponse.json({ tx });
    }
    case "license-issue": {
      const tx = createTx({ ...txInput, to: CONTRACTS.license, valueEth: body.valueEth ?? 0 });
      return NextResponse.json({ tx });
    }
    default: {
      const tx = createTx(txInput);
      return NextResponse.json({ tx });
    }
  }
}
