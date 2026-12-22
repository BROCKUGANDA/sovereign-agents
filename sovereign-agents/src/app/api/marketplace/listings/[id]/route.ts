import { NextResponse } from "next/server";
import { getListing, placeOffer, declineOffer } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = getListing(id);
  if (!listing) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ listing });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  if (body.action === "offer") {
    const offer = placeOffer(id, body.from, Number(body.amountEth), body.message);
    if (!offer) return NextResponse.json({ error: "listing not found" }, { status: 404 });
    return NextResponse.json({ offer });
  }
  if (body.action === "decline") {
    const offer = declineOffer(body.offerId);
    return NextResponse.json({ offer });
  }
  return NextResponse.json({ error: "unknown action" }, { status: 400 });
}
