import { NextResponse } from "next/server";
import crypto from "crypto";
import { creditEquipment, db, getOwnedEquipment, persist } from "@/lib/db";
import { getSession, jsonProblem, ok } from "@/lib/api-utils";
import type { EquipmentItem, EquipmentSlot } from "@/lib/types";
import { BASE_EQUIPMENT_CATALOGUE, EQUIPMENT_SLOTS } from "@/lib/equipment";
import { z } from "zod";

export const dynamic = "force-dynamic";

const SLOTS: EquipmentSlot[] = EQUIPMENT_SLOTS;

const createSchema = z.object({
  name: z.string().min(2).max(40),
  slot: z.enum(["core", "halo", "trail", "sigil"]),
  supply: z.number().int().min(1).max(100000),
  compatible: z.union([z.literal("all"), z.array(z.enum(["oracle", "sentinel", "nomad", "warden"])).min(1)]),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  note: z.string().max(200).optional(),
  editionId: z.string().max(78).optional(),
});

const equipSchema = z.object({
  action: z.enum(["equip", "unequip"]),
  agentId: z.string().min(1).max(64),
  slot: z.enum(["core", "halo", "trail", "sigil"]),
  itemId: z.string().max(64).optional(),
});

function catalogue(): EquipmentItem[] {
  db.equipment ??= [];
  return [...db.equipment, ...BASE_EQUIPMENT_CATALOGUE];
}

/** GET /api/equipment?agentId=&owner= — ERC-1155 equipment catalogue, loadout and balances. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const agentId = searchParams.get("agentId");
  const session = getSession(req);
  const owner = searchParams.get("owner") || session?.address || null;
  const items = catalogue();
  const loadout = agentId ? db.equipped?.[agentId] ?? {} : {};
  const owned = owner ? getOwnedEquipment(owner) : [];
  return NextResponse.json(
    { items, equipped: loadout, slots: SLOTS, owner, owned },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * POST /api/equipment
 *  - { name, slot, supply, compatible, color, note?, editionId? }  — create an equipment edition
 *    (minted edition; when editionId is given it references AgentAssetCollection.createEdition)
 *  - { action: "equip", agentId, slot, itemId }                    — owner only
 *  - { action: "unequip", agentId, slot }                          — owner only
 */
export async function POST(req: Request) {
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to manage equipment");
  const json = await req.json().catch(() => null);
  if (json && typeof json === "object" && "action" in (json as Record<string, unknown>)) {
    const parsed = equipSchema.safeParse(json);
    if (!parsed.success) return jsonProblem(400, "Invalid request", parsed.error.issues.map((i) => i.message).join("; "));
    const { action, agentId, slot, itemId } = parsed.data;
    const agent = db.agents.find((a) => a.id === agentId);
    if (!agent) return jsonProblem(404, "Agent not found");
    if (agent.owner.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the owner", "Only the agent owner can change equipment");
    }
    db.equipped ??= {};
    const loadout = (db.equipped[agentId] ??= {});
    if (action === "unequip") {
      delete loadout[slot];
      persist();
      return ok({ agentId, equipped: loadout });
    }
    if (!itemId) return jsonProblem(400, "itemId required", "Choose an equipment item to equip");
    const item = catalogue().find((i) => i.id === itemId);
    if (!item) return jsonProblem(404, "Equipment item not found");
    if (item.slot !== slot) return jsonProblem(400, "Slot mismatch", `${item.name} belongs in the ${item.slot} slot`);
    const compatible = item.compatible === "all" || item.compatible.includes(agent.form.type);
    if (!compatible) {
      return jsonProblem(409, "Incompatible equipment", `${item.name} is not compatible with ${agent.form.type}-class agents`);
    }
    loadout[slot] = item.id;
    persist();
    return ok({ agentId, equipped: loadout, item });
  }

  const parsed = createSchema.safeParse(json);
  if (!parsed.success) return jsonProblem(400, "Invalid equipment", parsed.error.issues.map((i) => i.message).join("; "));
  const input = parsed.data;
  const id = `eq-${crypto.randomBytes(4).toString("hex")}`;
  const item: EquipmentItem = {
    id,
    name: input.name,
    slot: input.slot,
    supply: input.supply,
    compatible: input.compatible,
    color: input.color,
    note: input.note ?? "",
    editionId: input.editionId,
    owner: session.address,
    createdAt: new Date().toISOString(),
  };
  db.equipment ??= [];
  db.equipment.unshift(item);
  // Mint the edition supply into the creator's vault so it can be equipped or
  // listed in the equipment marketplace (ERC-1155-style balance ledger).
  creditEquipment(item.id, session.address, item.supply);
  persist();
  return NextResponse.json({ item, owned: getOwnedEquipment(session.address) }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
