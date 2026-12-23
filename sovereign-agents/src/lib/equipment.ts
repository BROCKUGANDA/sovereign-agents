import type { EquipmentItem, EquipmentSlot } from "@/lib/types";

export const EQUIPMENT_SLOTS: EquipmentSlot[] = ["core", "halo", "trail", "sigil"];

/** Base ERC-1155 equipment catalogue (mirrors the contract edition model). */
export const BASE_EQUIPMENT_CATALOGUE: EquipmentItem[] = [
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

/** Activity label for an equipment trade in the global ledger. */
export function equipmentActivityDetail(itemName: string, action: "listed" | "bought" | "cancelled"): string {
  if (action === "listed") return `Equipment listed · ${itemName}`;
  if (action === "bought") return `Equipment bought · ${itemName}`;
  return `Equipment listing cancelled · ${itemName}`;
}
