import { NextResponse } from "next/server";
import { createListing, getListings } from "@/lib/db";
import { db } from "@/lib/db";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") ?? "active";
  const seller = searchParams.get("seller");
  let listings = getListings();
  if (status !== "all") listings = listings.filter((l) => l.status === status);
  if (seller) listings = listings.filter((l) => l.seller === seller);
  return NextResponse.json({ listings });
}

export async function POST(req: Request) {
  const body = await req.json();
  const { agentId, type, priceEth, seller } = body;
  if (!agentId || !priceEth) return NextResponse.json({ error: "agentId and priceEth required" }, { status: 400 });
  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) return NextResponse.json({ error: "agent not found" }, { status: 404 });
  if (agent.status === "draft") return NextResponse.json({ error: "cannot list a draft — mint first" }, { status: 400 });
  const listing = createListing({
    agentId,
    seller: seller ?? db.wallet?.address ?? agent.owner,
    type: type === "auction" ? "auction" : "fixed",
    priceEth: Number(priceEth),
    txHash: body.txHash,
  });
  if (!listing) return NextResponse.json({ error: "listing creation failed" }, { status: 400 });
  agent.provenance.push({
    id: `pv-${Date.now()}`,
    type: "listed",
    title: `Listed for ${priceEth} ETH`,
    detail: type === "auction" ? "Auction opened" : "Fixed price",
    actor: listing.seller,
    at: new Date().toISOString(),
  });
  return NextResponse.json({ listing });
}
