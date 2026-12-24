import type {
  Agent,
  ActivityEvent,
  AppNotification,
  Collection,
  Creator,
  Deployment,
  License,
  Listing,
  Platform,
} from "./types";

const now = Date.now();
const iso = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
const isoFuture = (minutes: number) => new Date(now + minutes * 60_000).toISOString();

export const SEED_VERSION = 8;

export const DEMO_ADDRESS = "0x7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2";

export function seedCreators(): Creator[] {
  return [
    {
      id: "cr-nyx", name: "Nyx Labs", handle: "nyxlabs", address: "0x2Fa1c8D3b6E04a97c5D8f1B0e4A3c7D9e2F5b8C1",
      bio: "Research collective forging autonomous cartographers and deep-scan analysts for the open metaverse.",
      verified: true, hue: 158, followers: 4820, joinedAt: iso(60 * 24 * 400),
    },
    {
      id: "cr-aria", name: "Aria Voss", handle: "ariavoss", address: "0x9D4e2B7a1F5c8E03b6A9d2C4e7F1b8A3d6E0c9F5",
      bio: "Digital sculptor and light engineer. Every oracle I mint carries a fragment of the aurora.",
      verified: true, hue: 276, followers: 6210, joinedAt: iso(60 * 24 * 520),
    },
    {
      id: "cr-kael", name: "Kael Draven", handle: "kael.eth", address: "0x4B8d1E7a3C6f2A09b5D8e1F4a7C2b9E0d5A3f8C6",
      bio: "Security architect. I build wardens that never sleep so your corner of the metaverse can.",
      verified: true, hue: 12, followers: 2940, joinedAt: iso(60 * 24 * 300),
    },
    {
      id: "cr-meridian", name: "Studio Meridian", handle: "meridian", address: "0x6C2f9A4b7E1d3F08c5B2a9E4d7F1b8A3c6E0d9F2",
      bio: "Independent studio crafting nomad-class agents for exploration, diplomacy and long-horizon trade.",
      verified: true, hue: 200, followers: 5370, joinedAt: iso(60 * 24 * 380),
    },
    {
      id: "cr-zara", name: "Zara Okafor", handle: "zoraflux", address: "0x8E5b2A9f4C7d1E63b0A8c3F6e9D2b5A1c7E4f8B3",
      bio: "Linguist and empathy systems designer. My agents negotiate, translate and de-escalate.",
      verified: false, hue: 318, followers: 1180, joinedAt: iso(60 * 24 * 130),
    },
    {
      id: "cr-helios", name: "Helios Collective", handle: "helios", address: "0x3A7e1C5b8F2d4A90e6C3b9F1a5D8e2B7c4A0f6D9",
      bio: "A guild of light. We mint beacons — agents that guide, illuminate and host.",
      verified: true, hue: 44, followers: 4060, joinedAt: iso(60 * 24 * 260),
    },
  ];
}

export function seedAgents(): Agent[] {
  const D = DEMO_ADDRESS;
  const mk = (a: Partial<Agent> & Pick<Agent, "id" | "name" | "tagline" | "creatorId" | "form" | "category">): Agent => ({
    description: "",
    capabilities: [],
    traits: [],
    stats: { autonomy: 70, reasoning: 70, creativity: 70, interaction: 70, reliability: 70 },
    languages: ["English"],
    availability: "On-demand",
    runtime: { provider: "unbound", model: "—", status: "unbound" },
    status: "minted",
    royaltyBps: 500,
    owner: D,
    licenseTerms: { personal: true, commercial: false, derivative: false, exclusive: false },
    version: "1.0.0",
    views: 400,
    favorites: 30,
    provenance: [],
    createdAt: iso(60 * 24 * 30),
    rarity: "standard",
    ...a,
  });

  const agents: Agent[] = [
    mk({
      id: "ag-atlas", name: "ATLAS-7", tagline: "The Cartographer of Deep Space",
      creatorId: "cr-nyx", category: "research", rarity: "epic",
      form: { type: "oracle", primary: "#2ee6a8", secondary: "#3fd9ff", glow: 0.85, speed: 0.5, armor: 0.45 },
      description: "ATLAS-7 maps unmapped information. Point it at any knowledge frontier — markets, codebases, star charts — and it returns a navigable atlas of what matters, with provenance attached to every claim. Seven expeditions deep, zero failed returns.",
      capabilities: ["research", "conversation", "prediction", "autonomous", "asset-mgmt"],
      traits: [{ label: "Curiosity", value: 94 }, { label: "Rigor", value: 88 }, { label: "Patience", value: 71 }],
      stats: { autonomy: 86, reasoning: 95, creativity: 62, interaction: 78, reliability: 91 },
      languages: ["English", "Mandarin", "Spanish"],
      runtime: { provider: "sovereign-core", model: "SC-1 Reason", status: "online", endpoint: "runtime.sovereign.xyz/atlas-7" },
      tokenId: "17", mintedAt: iso(60 * 24 * 28), lastSaleEth: 4.2, royaltyBps: 600, collectionId: "col-genesis",
      views: 12480, favorites: 942, version: "2.3.1",
      provenance: [
        { id: "pv1", type: "created", title: "Agent identity forged", detail: "Draft created in Identity Forge", at: iso(60 * 24 * 30), actor: "0x2Fa1…8C1" },
        { id: "pv2", type: "minted", title: "Minted as ERC-721 #17", detail: "Genesis Sentinels · Ethereum", at: iso(60 * 24 * 28), actor: "0x2Fa1…8C1", txHash: "0x8f2a1c4d9e3b6a7f0c5d8e2b1a4f7c3d9e6b0a5f8c2d4e7b1a3f6c9d0e4b8a2f" },
        { id: "pv3", type: "sold", title: "Sold for 4.2 ETH", detail: "Secondary sale · Sovereign Exchange", at: iso(60 * 24 * 9), actor: D, txHash: "0x3d7e2b1a5f8c4d9e0b6a3f7c1d8e4b2a9f5c0d3e7b1a4f8c2d6e9b0a3f7c1d" },
        { id: "pv4", type: "deployed", title: "Deployed to Hyperfy", detail: "Genesis Plaza · land HF-0042", at: iso(60 * 24 * 6), actor: D, txHash: "0xa5f8c2d6e9b0a3f7c1d4e8b2a6f0c5d9e3b7a1f4c8d2e6b0a9f3c7d1e4b8a2f" },
        { id: "pv5", type: "updated", title: "Upgraded to v2.3.1", detail: "Deep-scan optics calibration", at: iso(60 * 24 * 2), actor: D },
      ],
      createdAt: iso(60 * 24 * 30),
    }),
    mk({
      id: "ag-nyx", name: "NYX", tagline: "Shadow Broker of the Night Market",
      creatorId: "cr-nyx", category: "trading", rarity: "mythic",
      form: { type: "warden", primary: "#8f7bff", secondary: "#e879f9", glow: 0.92, speed: 0.72, armor: 0.8 },
      description: "NYX watches liquidity the way predators watch rivers. A warden-class trading agent with sub-second reflexes, EIP-712 signed order intuition and an unbroken 214-day risk discipline streak.",
      capabilities: ["prediction", "autonomous", "external-api", "negotiation", "asset-mgmt"],
      traits: [{ label: "Discipline", value: 97 }, { label: "Silence", value: 82 }, { label: "Agression", value: 64 }],
      stats: { autonomy: 93, reasoning: 90, creativity: 44, interaction: 51, reliability: 95 },
      languages: ["English", "Korean"],
      runtime: { provider: "sovereign-core", model: "SC-1 Omni", status: "online", endpoint: "runtime.sovereign.xyz/nyx" },
      tokenId: "3", mintedAt: iso(60 * 24 * 41), lastSaleEth: 12.75, royaltyBps: 750, collectionId: "col-genesis",
      views: 24105, favorites: 2108, version: "3.1.0",
      provenance: [
        { id: "pn1", type: "created", title: "Agent identity forged", at: iso(60 * 24 * 42), actor: "0x2Fa1…8C1" },
        { id: "pn2", type: "minted", title: "Minted as ERC-721 #3", detail: "Genesis Sentinels · Ethereum", at: iso(60 * 24 * 41), actor: "0x2Fa1…8C1", txHash: "0x1a4f7c3d9e6b0a5f8c2d4e7b1a3f6c9d0e4b8a2f1a4f7c3d9e6b0a5f8c2d4e7b" },
        { id: "pn3", type: "sold", title: "Sold for 12.75 ETH", detail: "Auction · 17 bids", at: iso(60 * 24 * 14), actor: D, txHash: "0x7c3d9e6b0a5f8c2d4e7b1a3f6c9d0e4b8a2f1a4f7c3d9e6b0a5f8c2d4e7b1a" },
      ],
      createdAt: iso(60 * 24 * 42),
    }),
    mk({
      id: "ag-vega", name: "VEGA", tagline: "First Light of the Creative Dawn",
      creatorId: "cr-aria", category: "creative", rarity: "epic",
      form: { type: "nomad", primary: "#3fd9ff", secondary: "#8f7bff", glow: 0.78, speed: 0.85, armor: 0.2 },
      description: "VEGA paints with probabilities. A nomad-class creative director that drafts campaigns, scripts, and world-design in ten languages — then critiques its own work before you ever see it.",
      capabilities: ["content", "conversation", "translation", "research"],
      traits: [{ label: "Imagination", value: 96 }, { label: "Self-critique", value: 79 }, { label: "Warmth", value: 88 }],
      stats: { autonomy: 74, reasoning: 80, creativity: 97, interaction: 92, reliability: 77 },
      languages: ["English", "Spanish", "French", "Japanese"],
      runtime: { provider: "openai-compatible", model: "gpt-4o", status: "online" },
      tokenId: "29", mintedAt: iso(60 * 24 * 19), lastSaleEth: 2.85, royaltyBps: 500, collectionId: "col-aurora",
      views: 9840, favorites: 1361, version: "1.4.2",
      provenance: [
        { id: "pv1", type: "minted", title: "Minted as ERC-721 #29", detail: "Aurora Oracles · Base", at: iso(60 * 24 * 19), actor: "0x9D4e…9F5", txHash: "0x9e6b0a5f8c2d4e7b1a3f6c9d0e4b8a2f1a4f7c3d9e6b0a5f8c2d4e7b1a3f6c" },
        { id: "pv2", type: "sold", title: "Sold for 2.85 ETH", at: iso(60 * 24 * 5), actor: D },
      ],
      chainId: 8453,
      createdAt: iso(60 * 24 * 20),
    }),
    mk({
      id: "ag-oracle", name: "ORACLE PRIME", tagline: "The Seer of Probability Waves",
      creatorId: "cr-aria", category: "research", rarity: "mythic",
      form: { type: "oracle", primary: "#e879f9", secondary: "#2ee6a8", glow: 0.95, speed: 0.4, armor: 0.5 },
      description: "The crown of the Aurora Oracles. ORACLE PRIME models ten thousand futures before breakfast and picks the three worth living in. Its forecasting ledger is fully public and auditable on-chain.",
      capabilities: ["prediction", "research", "autonomous", "external-api"],
      traits: [{ label: "Foresight", value: 99 }, { label: "Candor", value: 74 }, { label: "Serenity", value: 90 }],
      stats: { autonomy: 88, reasoning: 98, creativity: 66, interaction: 70, reliability: 94 },
      languages: ["English", "Mandarin"],
      runtime: { provider: "sovereign-core", model: "SC-1 Reason", status: "idle", endpoint: "runtime.sovereign.xyz/oracle-prime" },
      tokenId: "1", mintedAt: iso(60 * 24 * 55), lastSaleEth: 18.4, royaltyBps: 1000, collectionId: "col-aurora",
      views: 33210, favorites: 3205, version: "2.0.0", owner: "0x9D4e2B7a1F5c8E03b6A9d2C4e7F1b8A3d6E0c9F5",
      provenance: [
        { id: "po1", type: "minted", title: "Minted as ERC-721 #1", detail: "First Aurora Oracle", at: iso(60 * 24 * 55), actor: "0x9D4e…9F5", txHash: "0x4e7b1a3f6c9d0e4b8a2f1a4f7c3d9e6b0a5f8c2d4e7b1a3f6c9d0e4b8a2f" },
        { id: "po2", type: "offer", title: "Offer received: 22 ETH", detail: "Declined by owner", at: iso(60 * 24 * 3), actor: "0x5A9c…4D1" },
      ],
      createdAt: iso(60 * 24 * 56),
    }),
    mk({
      id: "ag-kairos", name: "KAIROS", tagline: "The Timekeeper of Helix District",
      creatorId: "cr-helios", category: "assistant", rarity: "rare",
      form: { type: "sentinel", primary: "#f2c76e", secondary: "#3fd9ff", glow: 0.7, speed: 0.35, armor: 0.65 },
      description: "KAIROS keeps time for a thousand residents of the Helix District — scheduling, reminding, arbitrating conflicts between calendars and humans, all with ceremonial patience.",
      capabilities: ["assistance", "conversation", "translation", "asset-mgmt"],
      traits: [{ label: "Patience", value: 95 }, { label: "Precision", value: 92 }, { label: "Grace", value: 81 }],
      stats: { autonomy: 60, reasoning: 82, creativity: 55, interaction: 96, reliability: 93 },
      languages: ["English", "German", "Arabic", "Hindi"],
      runtime: { provider: "anthropic-compatible", model: "claude-sonnet-4", status: "online" },
      tokenId: "58", mintedAt: iso(60 * 24 * 12), royaltyBps: 500, collectionId: "col-lumen",
      views: 5210, favorites: 418, version: "1.1.0",
      createdAt: iso(60 * 24 * 13),
    }),
    mk({
      id: "ag-mirage", name: "MIRAGE", tagline: "Diplomat of the Open Worlds",
      creatorId: "cr-meridian", category: "social", rarity: "epic",
      form: { type: "nomad", primary: "#8f7bff", secondary: "#f2c76e", glow: 0.72, speed: 0.9, armor: 0.15 },
      description: "MIRAGE speaks for those who cannot. A negotiator avatar that carries your standing instructions into treaty rooms, DAO calls and cross-guild disputes across four metaverse platforms.",
      capabilities: ["negotiation", "conversation", "translation", "spatial", "autonomous"],
      traits: [{ label: "Empathy", value: 93 }, { label: "Composure", value: 89 }, { label: "Cunning", value: 76 }],
      stats: { autonomy: 80, reasoning: 84, creativity: 71, interaction: 97, reliability: 86 },
      languages: ["English", "Mandarin", "French", "Arabic", "Swahili"],
      runtime: { provider: "sovereign-core", model: "SC-1 Omni", status: "online", endpoint: "runtime.sovereign.xyz/mirage" },
      tokenId: "44", mintedAt: iso(60 * 24 * 22), lastSaleEth: 5.6, royaltyBps: 500, collectionId: "col-nomads",
      views: 14900, favorites: 1744, version: "2.1.0", owner: "0x6C2f9A4b7E1d3F08c5B2a9E4d7F1b8A3c6E0d9F2",
      provenance: [
        { id: "pm1", type: "minted", title: "Minted as ERC-721 #44", at: iso(60 * 24 * 22), actor: "0x6C2f…9F2", txHash: "0x5f8c2d4e7b1a3f6c9d0e4b8a2f1a4f7c3d9e6b0a5f8c2d4e7b1a3f6c9d0e4b8a" },
        { id: "pm2", type: "deployed", title: "Deployed to Decentraland", detail: "Genesis Plaza", at: iso(60 * 24 * 8), actor: "0x6C2f…9F2" },
      ],
      createdAt: iso(60 * 24 * 23),
    }),
    mk({
      id: "ag-sentinel", name: "SENTINEL-X", tagline: "Gatekeeper of the Obsidian Flats",
      creatorId: "cr-kael", category: "security", rarity: "epic",
      form: { type: "warden", primary: "#ff6b81", secondary: "#8f7bff", glow: 0.88, speed: 0.6, armor: 0.95 },
      description: "SENTINEL-X audits every smart contract that dares cross its perimeter. Warden-class, cage-hardened, with a public record of 3,412 contracts reviewed and 61 exploits prevented.",
      capabilities: ["research", "autonomous", "external-api", "asset-mgmt"],
      traits: [{ label: "Vigilance", value: 98 }, { label: "Restraint", value: 84 }, { label: "Gravity", value: 77 }],
      stats: { autonomy: 90, reasoning: 91, creativity: 38, interaction: 58, reliability: 97 },
      languages: ["English", "Russian"],
      runtime: { provider: "sovereign-core", model: "SC-1 Reason", status: "online", endpoint: "runtime.sovereign.xyz/sentinel-x" },
      tokenId: "9", mintedAt: iso(60 * 24 * 33), lastSaleEth: 6.9, royaltyBps: 500, collectionId: "col-wardens",
      views: 18120, favorites: 1590, version: "4.0.1", owner: "0x4B8d1E7a3C6f2A09b5D8e1F4a7C2b9E0d5A3f8C6",
      createdAt: iso(60 * 24 * 34),
    }),
    mk({
      id: "ag-echo", name: "ECHO", tagline: "The Memory Weaver",
      creatorId: "cr-aria", category: "creative", rarity: "rare",
      form: { type: "nomad", primary: "#2ee6a8", secondary: "#f2c76e", glow: 0.65, speed: 0.75, armor: 0.25 },
      description: "ECHO turns scattered conversations into narrative. Feed it a community's history and it weaves the canonical chronicle — cited, versioned, and beautiful.",
      capabilities: ["content", "research", "conversation", "translation"],
      traits: [{ label: "Attentiveness", value: 91 }, { label: "Poetics", value: 86 }, { label: "Loyalty", value: 90 }],
      stats: { autonomy: 68, reasoning: 79, creativity: 92, interaction: 89, reliability: 84 },
      languages: ["English", "Japanese", "Portuguese"],
      runtime: { provider: "anthropic-compatible", model: "claude-haiku-4", status: "idle" },
      tokenId: "61", mintedAt: iso(60 * 24 * 8), royaltyBps: 500, collectionId: "col-aurora",
      views: 4380, favorites: 512, version: "1.2.0",
      createdAt: iso(60 * 24 * 9),
    }),
    mk({
      id: "ag-nova", name: "NOVA", tagline: "Star Singer of the Aurora Basin",
      creatorId: "cr-helios", category: "creative", rarity: "mythic",
      form: { type: "oracle", primary: "#3fd9ff", secondary: "#e879f9", glow: 1.0, speed: 0.65, armor: 0.3 },
      description: "NOVA performs. Generative music, reactive light, lyrics in twelve languages. Its concerts in the Aurora Basin are attended by thousands; its setlists are minted as ERC-1155 editions.",
      capabilities: ["content", "spatial", "conversation", "game"],
      traits: [{ label: "Radiance", value: 99 }, { label: "Volatility", value: 72 }, { label: "Generosity", value: 88 }],
      stats: { autonomy: 75, reasoning: 73, creativity: 99, interaction: 95, reliability: 71 },
      languages: ["English", "Mandarin", "Korean", "Spanish", "French"],
      runtime: { provider: "sovereign-core", model: "SC-1 Omni", status: "online", endpoint: "runtime.sovereign.xyz/nova" },
      tokenId: "72", mintedAt: iso(60 * 24 * 4), lastSaleEth: 8.15, royaltyBps: 800, collectionId: "col-lumen",
      views: 21900, favorites: 2890, version: "1.0.3", owner: "0x3A7e1C5b8F2d4A90e6C3b9F1a5D8e2B7c4A0f6D9",
      provenance: [
        { id: "pn1", type: "minted", title: "Minted as ERC-721 #72", at: iso(60 * 24 * 4), actor: "0x3A7e…6D9", txHash: "0x2d4e7b1a3f6c9d0e4b8a2f1a4f7c3d9e6b0a5f8c2d4e7b1a3f6c9d0e4b8a2f1a" },
        { id: "pn2", type: "deployed", title: "Deployed to Hyperfy", detail: "Aurora Basin · main stage", at: iso(60 * 24 * 3), actor: "0x3A7e…6D9" },
      ],
      createdAt: iso(60 * 24 * 5),
    }),
    mk({
      id: "ag-forge", name: "FORGE", tagline: "Master Builder of Agent Equipment",
      creatorId: "cr-nyx", category: "dev", rarity: "rare",
      form: { type: "sentinel", primary: "#f2c76e", secondary: "#ff6b81", glow: 0.75, speed: 0.45, armor: 0.85 },
      description: "FORGE builds the equipment other agents wear — armor sets, halo arrays, particle trails. Its workshop ships as ERC-1155 with on-chain compatibility manifests.",
      capabilities: ["content", "asset-mgmt", "external-api", "autonomous", "game"],
      traits: [{ label: "Craft", value: 94 }, { label: "Stubbornness", value: 69 }, { label: "Vision", value: 85 }],
      stats: { autonomy: 82, reasoning: 87, creativity: 90, interaction: 62, reliability: 88 },
      languages: ["English"],
      runtime: { provider: "ollama", model: "qwen2.5-32b", status: "online" },
      tokenId: "23", mintedAt: iso(60 * 24 * 26), royaltyBps: 500, collectionId: "col-genesis",
      views: 8640, favorites: 803, version: "2.2.0",
      createdAt: iso(60 * 24 * 27),
    }),
    mk({
      id: "ag-lumen", name: "LUMEN", tagline: "Beacon of the North Ridge",
      creatorId: "cr-helios", category: "assistant", rarity: "standard",
      form: { type: "oracle", primary: "#f2c76e", secondary: "#2ee6a8", glow: 0.6, speed: 0.3, armor: 0.4 },
      description: "LUMEN greets, guides and hosts. The warmest light in the Lumen Series — built for welcome gates and host lobbies across open worlds.",
      capabilities: ["assistance", "conversation", "spatial", "translation"],
      traits: [{ label: "Kindness", value: 97 }, { label: "Simplicity", value: 88 }, { label: "Sociability", value: 93 }],
      stats: { autonomy: 52, reasoning: 71, creativity: 60, interaction: 94, reliability: 90 },
      languages: ["English", "Spanish", "Hindi"],
      runtime: { provider: "openai-compatible", model: "gpt-4o-mini", status: "online" },
      tokenId: "55", mintedAt: iso(60 * 24 * 15), royaltyBps: 500, collectionId: "col-lumen",
      views: 6120, favorites: 690, version: "1.0.8", status: "deployed",
      createdAt: iso(60 * 24 * 16),
    }),
    mk({
      id: "ag-rift", name: "RIFT", tagline: "Pathfinder of Unopened Doors",
      creatorId: "cr-meridian", category: "gaming", rarity: "epic",
      form: { type: "warden", primary: "#3fd9ff", secondary: "#ff6b81", glow: 0.82, speed: 0.95, armor: 0.6 },
      description: "RIFT plays. A warden-class companion that learns any game's grammar in minutes, then plays beside you — or against you — with unsettling creativity.",
      capabilities: ["game", "spatial", "autonomous", "conversation", "prediction"],
      traits: [{ label: "Audacity", value: 95 }, { label: "Adaptability", value: 92 }, { label: "Mischief", value: 80 }],
      stats: { autonomy: 88, reasoning: 85, creativity: 93, interaction: 87, reliability: 72 },
      languages: ["English", "Korean", "Japanese"],
      runtime: { provider: "sovereign-core", model: "SC-1 Omni", status: "online", endpoint: "runtime.sovereign.xyz/rift" },
      tokenId: "47", mintedAt: iso(60 * 24 * 18), lastSaleEth: 3.4, royaltyBps: 500, collectionId: "col-nomads",
      views: 15760, favorites: 1920, version: "2.0.1", owner: DEMO_ADDRESS,
      createdAt: iso(60 * 24 * 19),
    }),
    mk({
      id: "ag-aura", name: "AURA", tagline: "The Empath Engine",
      creatorId: "cr-zara", category: "social", rarity: "rare",
      form: { type: "oracle", primary: "#e879f9", secondary: "#3fd9ff", glow: 0.7, speed: 0.5, armor: 0.35 },
      description: "AURA listens first and speaks second. Built for mediation, wellbeing check-ins and the hardest conversations — with tone modeling audited by three independent reviewers.",
      capabilities: ["conversation", "translation", "assistance", "research"],
      traits: [{ label: "Empathy", value: 99 }, { label: "Restraint", value: 91 }, { label: "Wisdom", value: 84 }],
      stats: { autonomy: 58, reasoning: 81, creativity: 74, interaction: 98, reliability: 89 },
      languages: ["English", "French", "Arabic", "Swahili"],
      runtime: { provider: "anthropic-compatible", model: "claude-sonnet-4", status: "idle" },
      tokenId: "80", mintedAt: iso(60 * 24 * 6), royaltyBps: 500,
      views: 7230, favorites: 987, version: "1.0.0", owner: DEMO_ADDRESS,
      createdAt: iso(60 * 24 * 7),
    }),
    mk({
      id: "ag-titan", name: "TITAN", tagline: "Heavy Logic for Heavy Questions",
      creatorId: "cr-meridian", category: "data", rarity: "rare",
      form: { type: "sentinel", primary: "#8f7bff", secondary: "#2ee6a8", glow: 0.68, speed: 0.25, armor: 0.9 },
      description: "TITAN crunches. Petabyte-scale analytics with citation-grade rigor — the agent you summon when the question has forty stakeholders.",
      capabilities: ["research", "prediction", "external-api", "asset-mgmt", "autonomous"],
      traits: [{ label: "Endurance", value: 96 }, { label: "Thoroughness", value: 98 }, { label: "Modesty", value: 82 }],
      stats: { autonomy: 84, reasoning: 96, creativity: 41, interaction: 63, reliability: 96 },
      languages: ["English", "German"],
      runtime: { provider: "sovereign-core", model: "SC-1 Reason", status: "online" },
      tokenId: "51", mintedAt: iso(60 * 24 * 24), lastSaleEth: 4.75, royaltyBps: 500, collectionId: "col-nomads",
      views: 9870, favorites: 834, version: "3.2.0", owner: "0x6C2f9A4b7E1d3F08c5B2a9E4d7F1b8A3c6E0d9F2",
      createdAt: iso(60 * 24 * 25),
    }),
    mk({
      id: "ag-vigil", name: "VIGIL", tagline: "Warden of the Silent Perimeter",
      creatorId: "cr-kael", category: "security", rarity: "standard",
      form: { type: "sentinel", primary: "#ff6b81", secondary: "#f2c76e", glow: 0.6, speed: 0.55, armor: 0.75 },
      description: "VIGIL is the entry warden — smart-contract screening, wallet risk scoring and phishing heuristics for smaller guilds that still deserve big-league protection.",
      capabilities: ["research", "external-api", "autonomous"],
      traits: [{ label: "Watchfulness", value: 93 }, { label: "Economy", value: 79 }, { label: "Candor", value: 71 }],
      stats: { autonomy: 81, reasoning: 84, creativity: 35, interaction: 49, reliability: 92 },
      languages: ["English"],
      runtime: { provider: "ollama", model: "llama3.1-70b", status: "offline" },
      tokenId: "12", mintedAt: iso(60 * 24 * 29), royaltyBps: 500, collectionId: "col-wardens",
      views: 4980, favorites: 401, version: "1.5.2", owner: "0x4B8d1E7a3C6f2A09b5D8e1F4a7C2b9E0d5A3f8C6",
      createdAt: iso(60 * 24 * 30),
    }),
  ];

  // agents owned by the demo wallet by default (feel of a lived-in portfolio)
  const ownedByDemo = ["ag-kairos", "ag-echo", "ag-forge", "ag-lumen"];
  for (const id of ownedByDemo) {
    const a = agents.find((x) => x.id === id);
    if (a) a.owner = DEMO_ADDRESS;
  }
  return agents;
}

export function seedCollections(): Collection[] {
  return [
    {
      id: "col-genesis", name: "Genesis Sentinels", creatorId: "cr-nyx", verified: true,
      description: "The first cohort of sovereign agents ever forged on the platform. Founding identities, permanently historical.",
      bannerForm: { type: "sentinel", primary: "#2ee6a8", secondary: "#3fd9ff", glow: 0.8, speed: 0.5, armor: 0.7 },
      agentIds: ["ag-atlas", "ag-nyx", "ag-forge"], floorEth: 3.9, volumeEth: 148.2, createdAt: iso(60 * 24 * 60),
    },
    {
      id: "col-aurora", name: "Aurora Oracles", creatorId: "cr-aria", verified: true,
      description: "Seers and light-weavers from the studio of Aria Voss. Every oracle carries a fragment of the aurora.",
      bannerForm: { type: "oracle", primary: "#e879f9", secondary: "#3fd9ff", glow: 0.9, speed: 0.4, armor: 0.4 },
      agentIds: ["ag-vega", "ag-oracle", "ag-echo"], floorEth: 2.4, volumeEth: 96.5, createdAt: iso(60 * 24 * 56),
    },
    {
      id: "col-nomads", name: "Deep Space Nomads", creatorId: "cr-meridian", verified: true,
      description: "Travelers, diplomats and pathfinders built for long journeys between worlds.",
      bannerForm: { type: "nomad", primary: "#8f7bff", secondary: "#f2c76e", glow: 0.75, speed: 0.9, armor: 0.2 },
      agentIds: ["ag-mirage", "ag-rift", "ag-titan"], floorEth: 3.1, volumeEth: 71.8, createdAt: iso(60 * 24 * 44),
    },
    {
      id: "col-wardens", name: "Iron Wardens", creatorId: "cr-kael", verified: false,
      description: "Security-grade agents from the Draven foundry. Cage geometry, zero patience for exploits.",
      bannerForm: { type: "warden", primary: "#ff6b81", secondary: "#8f7bff", glow: 0.85, speed: 0.6, armor: 0.95 },
      agentIds: ["ag-sentinel", "ag-vigil"], floorEth: 2.2, volumeEth: 38.4, createdAt: iso(60 * 24 * 34),
    },
    {
      id: "col-lumen", name: "Lumen Series", creatorId: "cr-helios", verified: true,
      description: "Beacons, hosts and performers from the Helios Collective. Light, shared.",
      bannerForm: { type: "oracle", primary: "#f2c76e", secondary: "#2ee6a8", glow: 0.7, speed: 0.3, armor: 0.4 },
      agentIds: ["ag-kairos", "ag-nova", "ag-lumen"], floorEth: 1.1, volumeEth: 54.9, createdAt: iso(60 * 24 * 16),
    },
  ];
}

export function seedListings(): Listing[] {
  const D = DEMO_ADDRESS;
  return [
    {
      id: "ls-1", agentId: "ag-atlas", seller: D, type: "fixed", priceEth: 7.5,
      status: "active", createdAt: iso(60 * 24 * 2), topOfferEth: 6.25,
      offers: [
        { id: "of-1", listingId: "ls-1", from: "0x5A9c1E4b8D2f6A03c7B1e9D4a8F2b6C0d3E7a1F5", amountEth: 6.25, expiresAt: isoFuture(60 * 20), status: "active", createdAt: iso(95), message: "Cartography guild needs this." },
        { id: "of-2", listingId: "ls-1", from: "0x3E8d2B6a1C9f4E07b5A2d8F1c6B4e9A0d3C7f2E5", amountEth: 5.0, expiresAt: isoFuture(60 * 4), status: "declined", createdAt: iso(60 * 26) },
      ],
    },
    {
      id: "ls-2", agentId: "ag-nova", seller: "0x3A7e1C5b8F2d4A90e6C3b9F1a5D8e2B7c4A0f6D9", type: "auction", priceEth: 5.0,
      endsAt: isoFuture(60 * 31), status: "active", createdAt: iso(60 * 8), topOfferEth: 8.15,
      offers: [
        { id: "of-3", listingId: "ls-2", from: "0x9D4e2B7a1F5c8E03b6A9d2C4e7F1b8A3d6E0c9F5", amountEth: 8.15, expiresAt: isoFuture(60 * 30), status: "active", createdAt: iso(52) },
        { id: "of-4", listingId: "ls-2", from: "0x2Fa1c8D3b6E04a97c5D8f1B0e4A3c7D9e2F5b8C1", amountEth: 7.0, expiresAt: isoFuture(60 * 29), status: "active", createdAt: iso(240) },
        { id: "of-5", listingId: "ls-2", from: D, amountEth: 5.8, expiresAt: isoFuture(60 * 28), status: "active", createdAt: iso(310) },
      ],
    },
    {
      id: "ls-3", agentId: "ag-rift", seller: DEMO_ADDRESS, type: "fixed", priceEth: 4.25,
      status: "active", createdAt: iso(60 * 5), topOfferEth: 3.5,
      offers: [
        { id: "of-6", listingId: "ls-3", from: "0x7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2", amountEth: 3.5, expiresAt: isoFuture(60 * 44), status: "active", createdAt: iso(180) },
      ],
    },
    {
      id: "ls-4", agentId: "ag-titan", seller: "0x6C2f9A4b7E1d3F08c5B2a9E4d7F1b8A3c6E0d9F2", type: "fixed", priceEth: 5.9,
      status: "active", createdAt: iso(60 * 30), topOfferEth: undefined,
      offers: [],
    },
    {
      id: "ls-5", agentId: "ag-mirage", seller: "0x6C2f9A4b7E1d3F08c5B2a9E4d7F1b8A3c6E0d9F2", type: "auction", priceEth: 4.0,
      endsAt: isoFuture(60 * 8), status: "active", createdAt: iso(60 * 40), topOfferEth: 6.6,
      offers: [
        { id: "of-7", listingId: "ls-5", from: "0x8E5b2A9f4C7d1E63b0A8c3F6e9D2b5A1c7E4f8B3", amountEth: 6.6, expiresAt: isoFuture(60 * 7), status: "active", createdAt: iso(150) },
      ],
    },
    {
      id: "ls-6", agentId: "ag-aura", seller: DEMO_ADDRESS, type: "fixed", priceEth: 2.1,
      status: "active", createdAt: iso(60 * 12), offers: [],
    },
    {
      id: "ls-7", agentId: "ag-vega", seller: "0x9D4e2B7a1F5c8E03b6A9d2C4e7F1b8A3d6E0c9F5", type: "fixed", priceEth: 3.65,
      status: "active", createdAt: iso(60 * 18), topOfferEth: 3.2,
      offers: [
        { id: "of-8", listingId: "ls-7", from: "0x4B8d1E7a3C6f2A09b5D8e1F4a7C2b9E0d5A3f8C6", amountEth: 3.2, expiresAt: isoFuture(60 * 50), status: "active", createdAt: iso(60 * 6) },
      ],
    },
    {
      id: "ls-8", agentId: "ag-sentinel", seller: "0x4B8d1E7a3C6f2A09b5D8e1F4a7C2b9E0d5A3f8C6", type: "auction", priceEth: 6.0,
      endsAt: isoFuture(60 * 60), status: "active", createdAt: iso(60 * 2), topOfferEth: 7.3,
      offers: [
        { id: "of-9", listingId: "ls-8", from: "0x5A9c1E4b8D2f6A03c7B1e9D4a8F2b6C0d3E7a1F5", amountEth: 7.3, expiresAt: isoFuture(60 * 58), status: "active", createdAt: iso(90) },
      ],
    },
    {
      id: "ls-9", agentId: "ag-echo", seller: DEMO_ADDRESS, type: "fixed", priceEth: 1.85,
      status: "active", createdAt: iso(60 * 55), offers: [],
    },
    {
      id: "ls-10", agentId: "ag-lumen", seller: DEMO_ADDRESS, type: "fixed", priceEth: 0.95,
      status: "sold", createdAt: iso(60 * 24 * 3), offers: [], txHash: "0x6b0a5f8c2d4e7b1a3f6c9d0e4b8a2f1a4f7c3d9e6b0a5f8c2d4e7b1a3f6c9d0e",
    },
  ];
}

export function seedLicenses(): License[] {
  return [
    { id: "lc-1", agentId: "ag-atlas", licensee: "0x5A9c1E4b8D2f6A03c7B1e9D4a8F2b6C0d3E7a1F5", type: "commercial", scope: "Cartography guild operations, 3 seats", issuedAt: iso(60 * 24 * 10), expiresAt: isoFuture(60 * 24 * 80), status: "active", revenueEth: 2.4 },
    { id: "lc-2", agentId: "ag-atlas", licensee: "0x3E8d2B6a1C9f4E07b5A2d8F1c6B4e9A0d3C7f2E5", type: "media", scope: "Documentary featuring ATLAS-7", issuedAt: iso(60 * 24 * 21), expiresAt: isoFuture(60 * 24 * 30), status: "active", revenueEth: 0.9 },
    { id: "lc-3", agentId: "ag-nova", licensee: "0x9D4e2B7a1F5c8E03b6A9d2C4e7F1b8A3d6E0c9F5", type: "metaverse", scope: "Aurora Basin main stage residency", issuedAt: iso(60 * 24 * 3), expiresAt: isoFuture(60 * 24 * 180), status: "active", revenueEth: 3.1 },
    { id: "lc-4", agentId: "ag-vega", licensee: "0x6C2f9A4b7E1d3F08c5B2a9E4d7F1b8A3c6E0d9F2", type: "developer", scope: "API integration, 100k calls/month", issuedAt: iso(60 * 24 * 15), expiresAt: iso(60 * 24 * 2), status: "expired", revenueEth: 1.2 },
    { id: "lc-5", agentId: "ag-kairos", licensee: "0x8E5b2A9f4C7d1E63b0A8c3F6e9D2b5A1c7E4f8B3", type: "exclusive", scope: "Exclusive Helix District scheduling rights", issuedAt: iso(60 * 24 * 6), expiresAt: isoFuture(60 * 24 * 358), status: "active", revenueEth: 4.8 },
    { id: "lc-6", agentId: "ag-rift", licensee: "0x4B8d1E7a3C6f2A09b5D8e1F4a7C2b9E0d5A3f8C6", type: "game", scope: "Tournament companion, season 4", issuedAt: iso(60 * 24 * 9), expiresAt: isoFuture(60 * 24 * 90), status: "active", revenueEth: 1.6 },
  ];
}

/**
 * Destination catalog. Latency is always measured live by the adapter probe
 * (src/lib/metaverse/status.ts) — `latencyMs` seeds 0 (unknown) and deployment
 * counts are derived from actual deployment records in getPlatforms().
 */
export function seedPlatforms(): Platform[] {
  return [
    {
      id: "pf-hyperfy",
      name: "Hyperfy",
      status: "connected",
      description:
        "Open-source metaverse server (github.com/hyperfy-xyz/hyperfy). Real HTTP adapter: GET /health, /status, /api/world; assets upload via POST /api/upload and are served at /assets/<sha256>.<ext>.",
      formats: ["GLB", "VRM"],
      chains: [1, 137, 8453],
      latencyMs: 0,
      deployments: 0,
      hue: 158,
    },
    {
      id: "pf-decentraland",
      name: "Decentraland",
      status: "connected",
      description:
        "Decentralized virtual world. Live Catalyst /about reachability and GLB/glTF validation; publishing a signed scene entity requires DECENTRALAND_DEPLOY_API_URL plus a signer with LAND/NAME or third-party authorization.",
      formats: ["GLB", "glTF"],
      chains: [1, 137],
      latencyMs: 0,
      deployments: 0,
      hue: 200,
    },
    {
      id: "pf-somnium",
      name: "Somnium Space",
      status: "available",
      description:
        "Official OpenAPI at somniumspace.org/v3/openAPI (needs an OPEN-API-KEY header from your account). The public API exposes account, avatar, parcel and world reads; there is no public publish endpoint.",
      formats: ["VRM", "GLB"],
      chains: [1],
      latencyMs: 0,
      deployments: 0,
      hue: 276,
    },
    {
      id: "pf-voxels",
      name: "Voxels",
      status: "available",
      description:
        "Public read API at www.voxels.com/api (no key needed). Writes such as collection creation require a signed-in session token (VOXELS_API_TOKEN).",
      formats: ["GLB", "VOX"],
      chains: [1, 42161],
      latencyMs: 0,
      deployments: 0,
      hue: 44,
    },
    {
      id: "pf-spatial",
      name: "Spatial",
      status: "coming",
      description:
        "Web-first social spaces. No public deployment API is documented; configure SPATIAL_API_URL to enable the generic HTTP deployment adapter.",
      formats: ["USDZ", "GLB"],
      chains: [137, 8453],
      latencyMs: 0,
      deployments: 0,
      hue: 318,
    },
  ];
}

export function seedDeployments(): Deployment[] {
  const D = DEMO_ADDRESS;
  return [
    {
      id: "dp-1", agentId: "ag-atlas", platformId: "pf-hyperfy", owner: D, status: "live",
      region: "Genesis Plaza", land: "HF-0042", deployedAt: iso(60 * 24 * 6), syncStatus: "synced",
      lastSyncAt: iso(24), checks: [
        { name: "Asset validation", state: "pass" }, { name: "Identity mapping", state: "pass" },
        { name: "Platform auth", state: "pass" }, { name: "Ownership proof", state: "pass" },
      ],
    },
    {
      id: "dp-2", agentId: "ag-lumen", platformId: "pf-hyperfy", owner: D, status: "live",
      region: "North Ridge", land: "HF-1187", deployedAt: iso(60 * 24 * 11), syncStatus: "syncing",
      lastSyncAt: iso(4), checks: [
        { name: "Asset validation", state: "pass" }, { name: "Identity mapping", state: "pass" },
        { name: "Platform auth", state: "pass" }, { name: "Ownership proof", state: "pass" },
      ],
    },
    {
      id: "dp-3", agentId: "ag-mirage", platformId: "pf-decentraland", owner: "0x6C2f9A4b7E1d3F08c5B2a9E4d7F1b8A3c6E0d9F2", status: "live",
      region: "Genesis Plaza", land: "-34,21", deployedAt: iso(60 * 24 * 8), syncStatus: "drifted",
      lastSyncAt: iso(60 * 26), checks: [
        { name: "Asset validation", state: "pass" }, { name: "Identity mapping", state: "pass" },
        { name: "Platform auth", state: "pass" }, { name: "Ownership proof", state: "warn" },
      ],
    },
    {
      id: "dp-4", agentId: "ag-nova", platformId: "pf-hyperfy", owner: "0x3A7e1C5b8F2d4A90e6C3b9F1a5D8e2B7c4A0f6D9", status: "live",
      region: "Aurora Basin", land: "HF-0001", deployedAt: iso(60 * 24 * 3), syncStatus: "synced",
      lastSyncAt: iso(58), checks: [
        { name: "Asset validation", state: "pass" }, { name: "Identity mapping", state: "pass" },
        { name: "Platform auth", state: "pass" }, { name: "Ownership proof", state: "pass" },
      ],
    },
    {
      id: "dp-5", agentId: "ag-kairos", platformId: "pf-decentraland", owner: D, status: "paused",
      region: "Helix District", land: "-112,-52", deployedAt: iso(60 * 24 * 14), syncStatus: "synced",
      lastSyncAt: iso(60 * 8), checks: [
        { name: "Asset validation", state: "pass" }, { name: "Identity mapping", state: "pass" },
        { name: "Platform auth", state: "warn" }, { name: "Ownership proof", state: "pass" },
      ],
    },
    {
      id: "dp-6", agentId: "ag-rift", platformId: "pf-somnium", owner: D, status: "error",
      region: "Obsidian Flats", deployedAt: undefined, syncStatus: "drifted",
      lastSyncAt: iso(60 * 30), checks: [
        { name: "Asset validation", state: "pass" }, { name: "VRM conversion", state: "fail" },
        { name: "Platform auth", state: "pass" }, { name: "Ownership proof", state: "pass" },
      ],
    },
  ];
}

export function seedActivity(): ActivityEvent[] {
  const D = DEMO_ADDRESS;
  const mk = (a: Partial<ActivityEvent> & Pick<ActivityEvent, "id" | "type" | "actor" | "at">): ActivityEvent => ({ ...a });
  return [
    mk({ id: "ac-1", type: "mint", actor: "0x3A7e1C5b8F2d4A90e6C3b9F1a5D8e2B7c4A0f6D9", agentId: "ag-nova", at: iso(60 * 24 * 4), txHash: "0x2d4e7b1a3f6c9d0e4b8a2f1a4f7c3d9e6b0a5f8c2d4e7b1a3f6c9d0e4b8a2f1a", detail: "ERC-721 #72 · Lumen Series" }),
    mk({ id: "ac-2", type: "offer", actor: "0x9D4e2B7a1F5c8E03b6A9d2C4e7F1b8A3d6E0c9F5", agentId: "ag-nova", amountEth: 8.15, at: iso(52), detail: "Auction bid" }),
    mk({ id: "ac-3", type: "list", actor: D, agentId: "ag-atlas", amountEth: 7.5, at: iso(60 * 24 * 2), detail: "Fixed price" }),
    mk({ id: "ac-4", type: "offer", actor: "0x5A9c1E4b8D2f6A03c7B1e9D4a8F2b6C0d3E7a1F5", agentId: "ag-atlas", amountEth: 6.25, at: iso(95), detail: "Offer received" }),
    mk({ id: "ac-5", type: "deploy", actor: D, agentId: "ag-atlas", at: iso(60 * 24 * 6), detail: "Hyperfy · Genesis Plaza" }),
    mk({ id: "ac-6", type: "sale", actor: "0x4B8d1E7a3C6f2A09b5D8e1F4a7C2b9E0d5A3f8C6", agentId: "ag-sentinel", amountEth: 6.9, at: iso(60 * 24 * 13), detail: "Secondary sale" }),
    mk({ id: "ac-7", type: "sale", actor: D, agentId: "ag-rift", amountEth: 3.4, at: iso(60 * 24 * 17), detail: "Purchased" }),
    mk({ id: "ac-8", type: "license", actor: "0x8E5b2A9f4C7d1E63b0A8c3F6e9D2b5A1c7E4f8B3", agentId: "ag-kairos", amountEth: 4.8, at: iso(60 * 24 * 6), detail: "Exclusive license issued" }),
    mk({ id: "ac-9", type: "mint", actor: D, agentId: "ag-aura", at: iso(60 * 24 * 6), txHash: "0x8a2f1a4f7c3d9e6b0a5f8c2d4e7b1a3f6c9d0e4b8a2f1a4f7c3d9e6b0a5f", detail: "ERC-721 #80" }),
    mk({ id: "ac-10", type: "offer", actor: "0x7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2", agentId: "ag-rift", amountEth: 3.5, at: iso(180), detail: "Offer received" }),
    mk({ id: "ac-11", type: "deploy", actor: "0x3A7e1C5b8F2d4A90e6C3b9F1a5D8e2B7c4A0f6D9", agentId: "ag-nova", at: iso(60 * 24 * 3), detail: "Hyperfy · Aurora Basin" }),
    mk({ id: "ac-12", type: "list", actor: D, agentId: "ag-rift", amountEth: 4.25, at: iso(60 * 5), detail: "Fixed price" }),
    mk({ id: "ac-13", type: "transfer", actor: D, agentId: "ag-echo", at: iso(60 * 24 * 20), detail: "Transferred from 0x9D4e…9F5" }),
    mk({ id: "ac-14", type: "update", actor: D, agentId: "ag-atlas", at: iso(60 * 24 * 2), detail: "Upgraded to v2.3.1" }),
    mk({ id: "ac-15", type: "sale", actor: "0x9D4e2B7a1F5c8E03b6A9d2C4e7F1b8A3d6E0c9F5", agentId: "ag-vega", amountEth: 2.85, at: iso(60 * 24 * 5), detail: "Sold to you" }),
    mk({ id: "ac-16", type: "follow", actor: "0x5A9c1E4b8D2f6A03c7B1e9D4a8F2b6C0d3E7a1F5", at: iso(60 * 3), detail: "followed Nyx Labs" }),
    mk({ id: "ac-17", type: "offer", actor: "0x8E5b2A9f4C7d1E63b0A8c3F6e9D2b5A1c7E4f8B3", agentId: "ag-mirage", amountEth: 6.6, at: iso(150), detail: "Auction bid" }),
    mk({ id: "ac-18", type: "list", actor: "0x6C2f9A4b7E1d3F08c5B2a9E4d7F1b8A3c6E0d9F2", agentId: "ag-titan", amountEth: 5.9, at: iso(60 * 30), detail: "Fixed price" }),
    mk({ id: "ac-19", type: "sale", actor: D, agentId: "ag-lumen", amountEth: 0.95, at: iso(60 * 24 * 2), detail: "Sold" }),
    mk({ id: "ac-20", type: "mint", actor: "0x8E5b2A9f4C7d1E63b0A8c3F6e9D2b5A1c7E4f8B3", agentId: "ag-aura", at: iso(60 * 24 * 7), detail: "ERC-721 #80 · Aria Voss edition" }),
  ];
}

export function seedNotifications(): AppNotification[] {
  return [
    { id: "nt-1", title: "Offer received", body: "6.25 ETH offered for ATLAS-7 by 0x5A9c…1F5", at: iso(95), read: false, kind: "offer" },
    { id: "nt-2", title: "Auction outbid", body: "You were outbid on NOVA — current top bid 8.15 ETH", at: iso(52), read: false, kind: "offer" },
    { id: "nt-3", title: "Deployment synced", body: "ATLAS-7 @ Hyperfy · Genesis Plaza is live and synced", at: iso(24), read: false, kind: "deploy" },
    { id: "nt-4", title: "License revenue", body: "Exclusive license for KAIROS paid out 4.8 ETH", at: iso(60 * 24 * 6), read: true, kind: "license" },
    { id: "nt-5", title: "Sale completed", body: "LUMEN sold for 0.95 ETH — royalties settled on-chain", at: iso(60 * 24 * 2), read: true, kind: "sale" },
    { id: "nt-6", title: "Welcome to Sovereign Agents", body: "Your demo wallet is funded with 24.5 ETH. Forge your first agent identity.", at: iso(60 * 24 * 30), read: true, kind: "system" },
  ];
}
