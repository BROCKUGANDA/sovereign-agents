import type { FormType, LicenseType } from "./types";

/**
 * Configurable deployment constants. Every value lives here so the platform
 * can move to another chain / fee policy without touching domain code.
 */
export const PLATFORM = {
  productName: "Sovereign Agents",
  companyName: "AI Azimara",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "https://agents.aiazimara.com",
  feeBps: 250, // 2.5% marketplace fee on every sale
  maxFeeBps: 500,
  maxRoyaltyBps: 1000, // matches the ERC-2981 royalty cap enforced by the contract
  defaultRoyaltyBps: 500,
} as const;

export const CHAINS = [
  { id: 1, name: "Ethereum", symbol: "ETH", color: "#8f9bff", testnet: false },
  { id: 8453, name: "Base", symbol: "ETH", color: "#3f6fff", testnet: false },
  { id: 137, name: "Polygon", symbol: "POL", color: "#a78bfa", testnet: false },
  { id: 42161, name: "Arbitrum", symbol: "ETH", color: "#3fd9ff", testnet: false },
  { id: 11155111, name: "Sepolia", symbol: "ETH", color: "#f2c76e", testnet: true },
] as const;

export function chainById(id?: number) {
  return CHAINS.find((c) => c.id === id) ?? CHAINS[0];
}

export const CHAIN_IDS: number[] = CHAINS.map((c) => c.id);

export const CONTRACTS = {
  identity: "0x7A1f3dC9b4E2a08D5c6F1b9E8d3A4c2B5e7F6a0D",
  assets: "0x3E9b2F8a1C7d4E6b9A0f3C5d8E1b4A7f2C6d9E0B",
  marketplace: "0xB4c8E1a7D3f5C2b9A0e6D4c8F1b3A7e5C2d9B0F6",
  auction: "0xD2e5F8a1B7c4E9d0A3f6C9b2E5d8A1f4C7b0E3a9",
  license: "0x6F1b4E8a2C7d5F0b3A9e6C2d8B5f1A7e4C0b3D9f2",
  delegation: "0x9A3e6C1b8D5f2A7c4E0b9D6a3C8f1B5e2A7d4C0f3",
  fees: "0x5C8d1B4a7F2e5C0b3A9d6E1c8B4f2A7e5D0c3B6a1",
} as const;

export const CATEGORIES = [
  { id: "research", label: "Research" },
  { id: "creative", label: "Creative" },
  { id: "assistant", label: "Virtual Assistance" },
  { id: "trading", label: "Trading & Markets" },
  { id: "gaming", label: "Gaming" },
  { id: "social", label: "Social & Diplomacy" },
  { id: "security", label: "Security" },
  { id: "dev", label: "Development" },
  { id: "data", label: "Data & Analytics" },
] as const;

export const CATEGORY_IDS: string[] = CATEGORIES.map((c) => c.id);

export const CAPABILITIES = [
  { id: "conversation", label: "Conversational Interaction", short: "Dialogue", icon: "MessageCircle" },
  { id: "research", label: "Research & Synthesis", short: "Research", icon: "Search" },
  { id: "content", label: "Content Creation", short: "Content", icon: "PenTool" },
  { id: "asset-mgmt", label: "Digital Asset Management", short: "Assets", icon: "Layers" },
  { id: "assistance", label: "Virtual Assistance", short: "Assist", icon: "LifeBuoy" },
  { id: "spatial", label: "Spatial Interaction", short: "Spatial", icon: "Box" },
  { id: "game", label: "Game Interactions", short: "Gaming", icon: "Gamepad2" },
  { id: "external-api", label: "External API Connectivity", short: "APIs", icon: "Plug" },
  { id: "autonomous", label: "Autonomous Task Execution", short: "Autonomy", icon: "Bot" },
  { id: "translation", label: "Multilingual Translation", short: "Linguist", icon: "Languages" },
  { id: "prediction", label: "Predictive Modeling", short: "Foresight", icon: "TrendingUp" },
  { id: "negotiation", label: "Negotiation & Deals", short: "Negotiate", icon: "Handshake" },
] as const;

export const CAPABILITY_IDS: string[] = CAPABILITIES.map((c) => c.id);

export function capById(id: string) {
  return CAPABILITIES.find((c) => c.id === id);
}

export const FORM_TYPES: { id: FormType; label: string; blurb: string }[] = [
  { id: "sentinel", label: "Sentinel", blurb: "Angular guardian frame — structural plating, watchful presence." },
  { id: "oracle", label: "Oracle", blurb: "Crystalline seer — haloed core, deep-scan optics." },
  { id: "nomad", label: "Nomad", blurb: "Wandering weave — fluid loops, particle wake." },
  { id: "warden", label: "Warden", blurb: "Heavy containment lattice — armored sphere, cage geometry." },
];

export const FORM_TYPE_IDS: FormType[] = FORM_TYPES.map((f) => f.id);

export const RUNTIME_PROVIDERS = [
  { id: "sovereign-core", label: "Sovereign Core Runtime", models: ["SC-1 Omni", "SC-1 Mini", "SC-1 Reason"] },
  { id: "openai-compatible", label: "OpenAI-compatible endpoint", models: ["gpt-4o", "gpt-4o-mini", "o3-mini"] },
  { id: "anthropic-compatible", label: "Anthropic-compatible endpoint", models: ["claude-sonnet-4", "claude-haiku-4"] },
  { id: "ollama", label: "Ollama (self-hosted)", models: ["llama3.1-70b", "qwen2.5-32b", "mistral-nemo"] },
  { id: "unbound", label: "Unbound (identity only)", models: ["—"] },
];

export const RUNTIME_PROVIDER_IDS: string[] = RUNTIME_PROVIDERS.map((p) => p.id);

export const LICENSE_TYPES: { id: LicenseType; label: string; blurb: string }[] = [
  { id: "personal", label: "Personal Use", blurb: "Private, non-commercial deployment of the agent." },
  { id: "commercial", label: "Commercial Use", blurb: "Revenue-generating operation of the agent." },
  { id: "game", label: "Game Integration", blurb: "Embed the agent inside a game or interactive experience." },
  { id: "metaverse", label: "Metaverse Deployment", blurb: "Public presence across supported virtual worlds." },
  { id: "media", label: "Content & Media", blurb: "Use the agent's likeness and outputs in media." },
  { id: "developer", label: "Developer Integration", blurb: "Programmatic API access to agent capabilities." },
  { id: "exclusive", label: "Exclusive License", blurb: "Sole rights for the license scope and duration." },
];

export const LICENSE_TYPE_IDS: LicenseType[] = LICENSE_TYPES.map((l) => l.id);

export const METAVERSE_REGIONS = [
  "Genesis Plaza",
  "North Ridge",
  "Aurora Basin",
  "Helix District",
  "Obsidian Flats",
  "Lumen Quarter",
];

export const LANGUAGES = [
  "English", "Mandarin", "Spanish", "Japanese", "French", "German",
  "Korean", "Portuguese", "Arabic", "Hindi", "Swahili", "Russian",
];

export const RARITY_ORDER: Record<string, number> = {
  standard: 0,
  rare: 1,
  epic: 2,
  mythic: 3,
};

export const RARITY_IDS = ["standard", "rare", "epic", "mythic"] as const;

export const TOKEN_PREFIXES = ["SA"];
