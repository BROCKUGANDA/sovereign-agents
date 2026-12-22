import { NextResponse } from "next/server";
import { getOffers, makeOffer, resolveOffer } from "@/lib/db";
import { isId, isPositiveNumber, jsonProblem, readJsonBody, sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Offers on listings — GET ?listingId=&status=, POST make, PATCH resolve. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const listingId = searchParams.get("listingId") ?? undefined;
  const status = (searchParams.get("status") ?? "active") as "active" | "accepted" | "declined" | "cancelled";
  return NextResponse.json({ offers: getOffers(listingId, status) });
}

export async function POST(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { listingId, from, amountEth, message, expiresInDays } = parsed.body;
  if (!isId(listingId)) return jsonProblem(400, "Invalid listing id");
  if (typeof from !== "string" || from.length < 3) return jsonProblem(400, "Invalid sender address");
  if (!isPositiveNumber(amountEth) || amountEth > 10000) return jsonProblem(400, "Invalid amount", "Offer must be between 0 and 10000 ETH");
  const offer = makeOffer({
    listingId,
    from,
    amountEth: Math.round(amountEth * 1000) / 1000,
    message: sanitizeText(message, 300) || undefined,
    expiresInDays: typeof expiresInDays === "number" && expiresInDays >= 1 && expiresInDays <= 30 ? expiresInDays : undefined,
  });
  return NextResponse.json({ offer }, { status: 201 });
}

export async function PATCH(req: Request) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { id, action } = parsed.body;
  if (!isId(id)) return jsonProblem(400, "Invalid offer id");
  if (action !== "accept" && action !== "decline" && action !== "cancel") {
    return jsonProblem(400, "Invalid action", "Use accept, decline or cancel");
  }
  const offer = resolveOffer(id, action);
  if (!offer) return jsonProblem(404, "Offer not found or not active");
  return NextResponse.json({ offer });
}
