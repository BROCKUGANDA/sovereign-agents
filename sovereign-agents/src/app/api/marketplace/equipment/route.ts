import { NextResponse } from "next/server";
import { addAudit, db, getEquipmentListings, createEquipmentListing, persist } from "@/lib/db";
import { getSession, jsonProblem, ok, parseWithSchema } from "@/lib/api-utils";
import { equipmentListingCreateSchema } from "@/lib/schemas";
import { BASE_EQUIPMENT_CATALOGUE } from "@/lib/equipment";
import type { EquipmentItem } from "@/lib/types";

export const dynamic = "force-dynamic";

function resolveItem(itemId: string): EquipmentItem | undefined {
  return (db.equipment ?? []).find((i) => i.id === itemId) ?? BASE_EQUIPMENT_CATALOGUE.find((i) => i.id === itemId);
}

/** GET /api/marketplace/equipment?status=active&seller= — equipment listings. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") ?? "active";
  const seller = searchParams.get("seller");
  let listings = getEquipmentListings();
  if (status !== "all") listings = listings.filter((l) => l.status === status);
  if (seller) listings = listings.filter((l) => l.seller.toLowerCase() === seller.toLowerCase());
  const items: Record<string, EquipmentItem> = {};
  for (const l of listings) {
    const item = resolveItem(l.itemId);
    if (item) items[item.id] = item;
  }
  return ok({ listings, items });
}

/** POST /api/marketplace/equipment — list owned equipment quantity at a fixed ETH price. */
export async function POST(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before listing equipment");
  const parsed = await parseWithSchema(req, equipmentListingCreateSchema);
  if (!parsed.ok) return parsed.response;
  const { itemId, priceEth, quantity = 1 } = parsed.body;
  const item = resolveItem(itemId);
  if (!item) return jsonProblem(404, "Equipment item not found");
  const listing = createEquipmentListing({ itemId, seller: session.address, priceEth, quantity });
  if (!listing) {
    return jsonProblem(409, "Insufficient equipment balance", `You do not own ${quantity} unit(s) of ${item.name} in your vault`);
  }
  addAudit({ actor: session.address, action: "Equipment listed", target: `${item.name} ×${quantity} for ${priceEth} ETH`, category: "marketplace", severity: "info" });
  persist();
  return NextResponse.json({ listing, item }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

