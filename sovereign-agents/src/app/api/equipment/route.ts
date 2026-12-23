import { NextResponse } from "next/server";
import crypto from "crypto";
import { db, persist } from "@/lib/db";
import { getSession, jsonProblem, ok } from "@/lib/api-utils";
import type { EquipmentItem, EquipmentSlot } from "@/lib/types";
import { z } from "zod";

export const dynamic = "force-dynamic";

const SLOTS: EquipmentSlot[] = ["core", "halo", "trail", "sigil"];

/** Base ERC-1155 equipment catalogue (mirrors the contract edition model). */
const BASE_CATALOGUE: EquipmentItem[] = [
  { id: "eq-core-obsidian", name: "Obsidian Plating", slot: "core", supply: 999, compatible: ["sentinel", "warden"], color: "#8f7bff", note: "Layered ablative shells that drink incoming light." },
  { id: "eq-core-iris", name: "Iris Bloom Core", slot: "core", supply: 640, compatible: "all", color: "#e879f9", note: "A phased plasma heart that shifts hue with intent." },
  { id: "eq-core-driftwood", name: "Driftwood Charm Core", slot: "core", supply: 888, compatible: ["nomad"], color: "#7dffd4", note: "Salvaged wayfarer lattice, warm to the touch." },
  { id: "eq-halo-aurora", name: "Aurora Halo Array", slot: "halo", supply: 512, compatible: "all", color: "#2ee6a8", note: "Twin orbital rings tuned to the vessel's palette." },
  { id: "eq-halo-meridian", name: "Meridian Ring", slot: "halo", supply: 320, compatible: "all", color: "#f2c76e", note: "A single gold band that tracks the local star." },
  { id: "eq-halo-helix", name: "Helix Crown", slot: "halo", supply: 210, compatible: ["oracle", "warden"], color: "#3fd9ff", note: "Spiraling ice-blue filaments with deep-scan focus." },
  { id: "eq-trail-comet", name: "Comet Trail", slot: "trail", supply: 256, compatible: ["nomad", "oracle"], color: "#3fd9ff", note: "Ionized wake that lingers a half-second longer." },
  { id: "eq-trail-solar", name: "Solar Wake", slot: "trail", supply: 200, compatible: ["nomad"], color: "#f2c76e", note: "Golden particle surf for high-velocity cruising." },
  { id: "eq-trail-void", name: "Void Anchor Trail", slot: "trail", supply: 144, compatible: ["sentinel", "warden"], color: "#ff6b81", note: "Gravity droplets that bend the grid behind you." },
  { id: "eq-sigil-deepscan", name: "Sigil of Deep Scan", slot: "sigil", supply: 128, compatible: ["oracle"], color: "#3fd9ff", note: "Optic rune that widens perception radius." },
  { id: "eq-sigil-wardens", name: "Warden's Cage Sigil", slot: "sigil", supply: 96, compatible: ["warden"], color: "#8f7bff", note: "Miniature containment lattice over the core." },
  { id: "eq-sigil-passage", name: "Sigil of Quiet Passage", slot: "sigil", supply: 176, compatible: ["sentinel", "nomad"], color: "#2ee6a8", note: "Softens attention signatures in dense crowds." },
];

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
  return [...db.equipment, ...BASE_CATALOGUE];
}

/** GET /api/equipment?agentId= — ERC-1155 equipment catalogue + the agent's equipped loadout. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const agentId = searchParams.get("agentId");
  const items = catalogue();
  const loadout = agentId ? db.equipped?.[agentId] ?? {} : {};
  return NextResponse.json(
    { items, equipped: loadout, slots: SLOTS },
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
  persist();
  return NextResponse.json({ item }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
