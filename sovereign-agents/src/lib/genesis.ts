/**
 * Agent Genesis Protocol: genesis tiers, tier <-> rarity mapping, identity
 * glyph generation and the genesis metadata shape.
 *
 * Genesis rarity describes creation/collection scarcity ONLY. Competitive
 * standing lives separately in the Arena (src/lib/arena-core.ts) and the two
 * are never combined into one number.
 *
 * Tier definitions (five, configurable per collection):
 *   INITIATE      common      particle assembly, holographic scan
 *   ASCENDANT     uncommon    metallic formation, silver orbital rings
 *   ELITE          rare        gold particle streams, dramatic identity reveal
 *   SOVEREIGN     epic        dimensional portal, multiple orbital systems
 *   TRANSCENDENT  legendary   bespoke cinematic, unique visual signature
 */
import type { Rarity } from "@/lib/types";
import { hashSeed } from "@/lib/utils";

export type GenesisTierId = "initiate" | "ascendant" | "elite" | "sovereign" | "transcendent";

export interface GenesisTier {
  id: GenesisTierId;
  name: string;
  numeral: string;
  rarityLabel: "Common" | "Uncommon" | "Rare" | "Epic" | "Legendary";
  /** The legacy `Agent.rarity` value this tier corresponds to. */
  legacyRarity: Rarity;
  maxSupply: number; // 0 = open
  color: string;
  accent: string;
  description: string;
  /** Visual effects shown in the tier cinematic. */
  vfx: string[];
  /** Rough reveal duration (ms) at full motion. */
  revealMs: number;
  /** Intro order for sort (asc). */
  rank: number;
}

export const GENESIS_TIERS: GenesisTier[] = [
  {
    id: "initiate",
    name: "INITIATE",
    numeral: "I",
    rarityLabel: "Common",
    legacyRarity: "standard",
    maxSupply: 0,
    color: "#98a1bd",
    accent: "#2ee6a8",
    description: "Standard genesis. Basic identity, holographic scan and particle assembly.",
    vfx: ["Particle assembly", "Holographic scan", "Subtle light activation", "Standard identity reveal"],
    revealMs: 3600,
    rank: 1,
  },
  {
    id: "ascendant",
    name: "ASCENDANT",
    numeral: "II",
    rarityLabel: "Uncommon",
    legacyRarity: "rare",
    maxSupply: 1000,
    color: "#3fd9ff",
    accent: "#8f9bff",
    description: "Enhanced genesis with metallic material formation and silver orbital rings.",
    vfx: ["Metallic material formation", "Silver orbital rings", "Energy activation", "Enhanced camera orbit"],
    revealMs: 4600,
    rank: 2,
  },
  {
    id: "elite",
    name: "ELITE",
    numeral: "III",
    rarityLabel: "Rare",
    legacyRarity: "epic",
    maxSupply: 500,
    color: "#8f7bff",
    accent: "#f2c76e",
    description: "Premium genesis: gold particle streams, volumetric light and dramatic identity reveal.",
    vfx: ["Gold particle streams", "Armor manifestation", "Volumetric light", "Dramatic identity reveal"],
    revealMs: 5600,
    rank: 3,
  },
  {
    id: "sovereign",
    name: "SOVEREIGN",
    numeral: "IV",
    rarityLabel: "Epic",
    legacyRarity: "mythic",
    maxSupply: 100,
    color: "#e879f9",
    accent: "#3fd9ff",
    description: "Highly limited edition with spatial portal, multiple orbital systems and cinematic lighting.",
    vfx: ["Spatial portal", "Multiple orbital systems", "Cinematic environmental lighting", "Complex character manifestation"],
    revealMs: 6800,
    rank: 4,
  },
  {
    id: "transcendent",
    name: "TRANSCENDENT",
    numeral: "V",
    rarityLabel: "Legendary",
    legacyRarity: "mythic",
    maxSupply: 10,
    color: "#f2c76e",
    accent: "#e879f9",
    description: "One-of-one reserved genesis. Bespoke cinematic sequence and unique visual signature.",
    vfx: ["Bespoke environment", "Custom camera sequence", "Advanced shader effects", "Unique visual signature"],
    revealMs: 8200,
    rank: 5,
  },
];

export const TIER_BY_ID: Record<GenesisTierId, GenesisTier> = Object.fromEntries(
  GENESIS_TIERS.map((t) => [t.id, t])
) as Record<GenesisTierId, GenesisTier>;

/**
 * Map the legacy rarity field to a genesis tier (single source of the mapping).
 * Legacy rarity is a display fallback only: no hash, seed or caller can promote
 * an agent to a higher tier. Authoritative tiers come from genesis records
 * resolved server-side by the genesis policy at prepare-mint.
 */
export function tierForRarity(rarity: Rarity | string | undefined, seed = ""): GenesisTier {
  void seed; // legacy signature: seeds never promote a tier
  if (rarity === "standard") return TIER_BY_ID.initiate;
  if (rarity === "rare") return TIER_BY_ID.ascendant;
  if (rarity === "epic") return TIER_BY_ID.elite;
  if (rarity === "mythic") return TIER_BY_ID.sovereign;
  return TIER_BY_ID.initiate;
}

export function tierForAgent(agent: { rarity?: string; id?: string; genesisTier?: string }): GenesisTier {
  if (agent.genesisTier && agent.genesisTier in TIER_BY_ID) return TIER_BY_ID[agent.genesisTier as GenesisTierId];
  return tierForRarity(agent.rarity, agent.id ?? "");
}

/**
 * Deterministic identity glyph: an SVG derived from the agent id + tier.
 * The same inputs always produce the same glyph; different agents produce
 * different glyphs.
 */
export function identityGlyph(agentId: string, tier: GenesisTier, size = 96): string {
  const h = hashSeed(`glyph:${agentId}`);
  const h2 = hashSeed(`glyph2:${agentId}`);
  const shapes = 5 + (h % 4);
  const rotation = h % 360;
  const poly: string[] = [];
  const cx = 50;
  const cy = 50;
  for (let i = 0; i < shapes; i++) {
    const angle = (Math.PI * 2 * i) / shapes + (h2 % 100) / 100;
    const radius = 18 + ((hashSeed(`${agentId}-r-${i}`) % 22));
    poly.push(`${(cx + Math.cos(angle) * radius).toFixed(1)},${(cy + Math.sin(angle) * radius).toFixed(1)}`);
  }
  const ringCount = tier.rank + 1;
  const rings = Array.from({ length: ringCount }, (_, i) => {
    const r = 26 + i * 6;
    const op = (0.55 - i * 0.09).toFixed(2);
    return `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${tier.accent}" stroke-opacity="${op}" stroke-width="${i === 0 ? 1.2 : 0.8}"/>`;
  }).join("");
  const gems = Array.from({ length: tier.rank }, (_, i) => {
    const angle = (Math.PI * 2 * i) / Math.max(1, tier.rank) + rotation / 57.3;
    const r = 40;
    return `<circle cx="${(50 + Math.cos(angle) * r).toFixed(1)}" cy="${(50 + Math.sin(angle) * r).toFixed(1)}" r="${1.6 + (tier.rank > 3 ? 0.6 : 0)}" fill="${tier.color}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="Identity glyph for ${agentId}"><defs><radialGradient id="g-${h}" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="${tier.color}" stop-opacity="0.35"/><stop offset="100%" stop-color="${tier.color}" stop-opacity="0"/></radialGradient></defs><rect width="100" height="100" rx="12" fill="url(#g-${h})"/><g transform="rotate(${rotation} 50 50)">${rings}<polygon points="${poly.join(" ")}" fill="${tier.color}" fill-opacity="0.18" stroke="${tier.color}" stroke-width="1.1"/></g>${gems}<circle cx="50" cy="50" r="${3 + tier.rank * 0.6}" fill="${tier.color}"/></svg>`;
}

export interface GenesisMetadata {
  name: string;
  description: string;
  image: string;
  external_url: string;
  attributes: { trait_type: string; value: string | number }[];
  properties: {
    agent_id: string;
    collection_id: string | null;
    genesis_version: string;
    genesis_tier: string;
    genesis_rarity: string;
    genesis_source: string;
    capability_registry: string;
    provenance_reference: string;
    asset_manifest: string | null;
  };
}

export function genesisMetadata(input: {
  agent: {
    id: string;
    name: string;
    description: string;
    rarity?: string;
    genesisTier?: string;
    collectionId?: string;
    category: string;
    capabilities: string[];
    tokenId?: string;
    owner: string;
    chainId?: number;
    contract?: string;
    version: string;
    genesisSource?: string;
    genesisOrigin?: string;
  };
  image: string;
  externalUrl: string;
  assetManifest?: string | null;
  capLabel?: (id: string) => string;
}): GenesisMetadata {
  const { agent } = input;
  const tier = tierForAgent(agent);
  const properties = {
    agent_id: agent.id,
    collection_id: agent.collectionId ?? null,
    genesis_version: "1.0",
    genesis_tier: tier.name,
    genesis_rarity: tier.rarityLabel,
    genesis_source: agent.genesisSource ?? "creator",
    capability_registry: `/api/agents/${agent.id}/metadata#capabilities`,
    provenance_reference: `/agents/${agent.id}`,
    asset_manifest: input.assetManifest ?? null,
  };
  return {
    name: agent.name,
    description: agent.description,
    image: input.image,
    external_url: input.externalUrl,
    attributes: [
      { trait_type: "Genesis Tier", value: tier.name },
      { trait_type: "Genesis Rarity", value: tier.rarityLabel },
      { trait_type: "Origin", value: agent.genesisOrigin ?? "Creator Genesis" },
      { trait_type: "Edition", value: tier.rarityLabel },
      { trait_type: "Agent Class", value: agent.category },
      { trait_type: "Token ID", value: agent.tokenId ?? "unminted" },
      { trait_type: "Chain ID", value: agent.chainId ?? 0 },
      { trait_type: "Version", value: agent.version },
      ...agent.capabilities.map((c) => ({ trait_type: "Capability", value: input.capLabel ? input.capLabel(c) : c })),
    ],
    properties,
  };
}

/** Validate collaborator shares. Returns a rejection reason, or null when valid (total must not exceed 100%). */
export function validateContributorShares(
  contributors: { address?: string; bps?: number; role?: string; creatorId?: string; royaltyBps?: number }[] | null | undefined
): string | null {
  if (!Array.isArray(contributors) || contributors.length === 0) return "At least one contributor is required";
  if (contributors.length > 8) return "At most 8 contributors are supported";
  let total = 0;
  for (const c of contributors) {
    const id = c.address ?? c.creatorId ?? "";
    if (!id.trim()) return "Every contributor needs an address or creator id";
    const bps = c.bps ?? c.royaltyBps ?? 0;
    if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) return "Contributor shares must be whole basis points between 0 and 10000";
    total += bps;
  }
  if (total > 10_000) return `Contributor shares total ${(total / 100).toFixed(2)}% - they must not exceed 100%`;
  if (total <= 0) return "Contributor shares must total more than 0%";
  return null;
}

/** Canonical collaboration attestation message (shared by client signing and server verification). */
export function collaborationMessage(agentId: string, contributors: { address: string; bps: number; role?: string }[]): string {
  const lines = contributors
    .map((c) => `${c.address.toLowerCase()}:${c.bps}:${c.role ?? "contributor"}`)
    .sort()
    .join("\n");
  return `Sovereign Agents — Collaborative Genesis\nAgent: ${agentId}\nSplits (basis points, sum 10000):\n${lines}`;
}

export function tierDistribution(): { id: GenesisTierId; name: string; rarity: string; count: number; maxSupply: number; color: string }[] {
  return GENESIS_TIERS.map((t) => ({
    id: t.id,
    name: t.name,
    rarity: t.rarityLabel,
    count: 0,
    maxSupply: t.maxSupply,
    color: t.color,
  }));
}
