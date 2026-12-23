import { NextResponse } from "next/server";
import { addAudit, cancelEquipmentListing, db, getEquipmentListing, persist, purchaseEquipmentListing } from "@/lib/db";
import { getSession, jsonProblem, ok, parseBody } from "@/lib/api-utils";
import { equipmentListingActionSchema } from "@/lib/schemas";
import { BASE_EQUIPMENT_CATALOGUE } from "@/lib/equipment";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = getEquipmentListing(id);
  if (!listing) return jsonProblem(404, "Equipment listing not found");
  const item = (db.equipment ?? []).find((i) => i.id === listing.itemId) ?? BASE_EQUIPMENT_CATALOGUE.find((i) => i.id === listing.itemId);
  return ok({ listing, item });
}

/** POST /api/marketplace/equipment/[id] — buy or cancel an equipment listing. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = getEquipmentListing(id);
  if (!listing) return jsonProblem(404, "Equipment listing not found");
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to trade equipment");
  const parsedBody = await parseBody(req);
  if (!parsedBody.ok) return parsedBody.response;
  const validated = equipmentListingActionSchema.safeParse(parsedBody.body);
  if (!validated.success) {
    return jsonProblem(400, "Invalid request", validated.error.issues.map((i) => i.message).join("; "));
  }

  if (validated.data.action === "cancel") {
    if (listing.seller.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the seller", "Only the seller can cancel this equipment listing");
    }
    const cancelled = cancelEquipmentListing(id, session.address);
    if (!cancelled) return jsonProblem(409, "Listing is not active");
    addAudit({ actor: session.address, action: "Equipment listing cancelled", target: `${listing.itemId} · ${listing.id}`, category: "marketplace", severity: "info" });
    persist();
    return ok({ listing: cancelled });
  }

  const sold = purchaseEquipmentListing(id, session.address);
  if (!sold) {
    return jsonProblem(409, "Purchase failed", "The listing is no longer active, or you are the seller");
  }
  addAudit({
    actor: session.address,
    action: "Equipment purchased",
    target: `${sold.itemId} ×${sold.quantity} for ${sold.priceEth} ETH`,
    category: "marketplace",
    severity: "info",
  });
  persist();
  return NextResponse.json({ listing: sold, buyer: session.address }, { headers: { "Cache-Control": "no-store" } });
}
