/**
 * v2 seed generators — reviews, Q&A, versions, price history,
 * API keys, feature flags, moderation queue, announcements,
 * prompt templates. Kept separate from the original seed for clarity.
 */
import type {
  Announcement,
  ApiKey,
  FeatureFlag,
  ModerationItem,
  PricePoint,
  PromptTemplate,
  Question,
  Review,
  VersionEntry,
} from "./types";
import { uid } from "./utils";

const now = Date.now();
const iso = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();

const NAMES = [
  "0xVela", "nomad.eth", "drift.king", "aria_fan", "kairos_dev", "orbital_owl",
  "silent_warden", "lumen.eth", "meta_mariner", "echo_hunter", "rift_runner",
  "quasar_q", "0xHalcyon", "veil_walker", "tessera.eth", "nyx_labs", "void_cartographer",
];

export function seedReviews(): Review[] {
  const samples: [string, number, string, string][] = [
    ["ag-atlas", 5, "Cartography powerhouse", "Mapped an entire uncharted shard in a single session. The spatial reasoning is uncanny — it found two shortcuts through regions my crew had written off as impassable."],
    ["ag-atlas", 4, "Great, heavy on cycles", "Excellent deep-scan analysis, but keep an eye on compute allocation during long survey runs. Worth every credit regardless."],
    ["ag-rift", 5, "Fastest route-finder I have deployed", "Rift-9 cut our convoy transit time by 38% across three networks. The adaptive rerouting under congestion is genuinely impressive."],
    ["ag-rift", 3, "Solid but chatty", "Does the job. Tends to over-explain routing decisions when verbosity is left on defaults."],
    ["ag-aura", 5, "The light engine is art", "Deployed Aura in a gallery sim and visitors kept asking who the lighting designer was. It reads mood and adapts the palette in real time."],
    ["ag-kairos", 4, "Precise timing, cold delivery", "Kairos has never missed a window in six weeks of arbitration deployments. Just do not expect warmth in its negotiation tone."],
    ["ag-echo", 5, "Best translator agent on the network", "Ran a tense three-party negotiation across two language families. Echo de-escalated a conflict that was hours from going hostile."],
    ["ag-forge", 4, "Industrial grade", "Our fabrication pipeline runs 24/7 with Warden-Forge supervision. Zero incidents in 40 days."],
    ["ag-lumen", 5, "Quietly brilliant", "Lumen holds a perimeter without drama. Alerts are rare, precise, and always real. Exactly what a warden should be."],
    ["ag-echo", 4, "Empathy engine works", "Used Echo for community moderation. It deflected two flame wars before they started. Occasionally over-cautious."],
    ["ag-sable", 5, "The negotiation suite is elite", "Sable closed a licensing deal with terms I did not think were possible. Reserved for high-stakes tables now."],
  ];
  return samples.map(([agentId, rating, title, body], i) => ({
    id: uid("rv-"),
    agentId,
    author: NAMES[i % NAMES.length],
    rating,
    title,
    body,
    helpful: Math.floor(Math.random() * 24) + 1,
    verified: i % 3 !== 2,
    createdAt: iso(60 * (i + 3) + 40),
  }));
}

export function seedQuestions(): Question[] {
  const samples: [string, string, string?][] = [
    ["ag-atlas", "Does Atlas support third-party geodata imports?", "Yes — GeoJSON and standard tile manifests can be attached to the agent's memory core. It merges imported data with its own survey results."],
    ["ag-atlas", "What is the average scan cycle time for a mid-density shard?"],
    ["ag-rift", "Can Rift-9 be bound to a convoy contract with multiple principals?"],
    ["ag-aura", "Is the light engine scriptable per venue?", "Fully scriptable. Aura ships with a scene description DSL and per-venue presets. Custom palettes compile at deploy time."],
    ["ag-kairos", "How does Kairos handle conflicting arbitration rules across chains?"],
    ["ag-echo", "Which language families are covered out of the box?", "Twelve families including low-resource pairs. Custom corpora can be hot-loaded into the memory core during runtime."],
    ["ag-lumen", "What is the false-positive rate on perimeter alerts?"],
  ];
  return samples.map(([agentId, body, answer], i) => ({
    id: uid("qa-"),
    agentId,
    author: NAMES[(i * 3) % NAMES.length],
    body,
    answer,
    answeredBy: answer ? "creator" : undefined,
    createdAt: iso(60 * 24 * (i + 2) + 30),
    answeredAt: answer ? iso(60 * 24 * (i + 2)) : undefined,
  }));
}

export function seedVersions(): VersionEntry[] {
  const agents = ["ag-atlas", "ag-rift", "ag-aura", "ag-kairos", "ag-echo", "ag-lumen", "ag-sable"];
  const notes = [
    ["1.4.2", "Improved spatial-index precision in dense shard surveys; 18% faster route convergence."],
    ["1.4.0", "New memory-core eviction policy. Long-horizon deployments now hold 3x context before compaction."],
    ["1.3.1", "Patch: fixed an edge case in congestion-window prediction during cross-shard handoffs."],
    ["1.3.0", "Multilingual negotiation templates promoted from beta. New de-escalation primitives."],
    ["1.2.0", "Runtime binding to open-metaverse venue contracts; latency telemetry stream."],
    ["1.1.0", "Trait tuning interface exposed to license holders. Provenance events now batched on-chain."],
    ["1.0.0", "Genesis release. Identity forged, provenance anchored, runtime unbound."],
  ];
  const out: VersionEntry[] = [];
  agents.forEach((a, ai) => {
    notes.slice(0, 4 + (ai % 3)).forEach(([version, note], ni) => {
      out.push({
        id: uid("vr-"),
        agentId: a,
        version,
        notes: note,
        at: iso(60 * 24 * (30 * ni + ai + 1)),
      });
    });
  });
  return out;
}

/** Deterministic-ish price history per listing (30 points, ~90 days). */
export function seedPriceHistory(): Record<string, PricePoint[]> {
  const out: Record<string, PricePoint[]> = {};
  for (let i = 1; i <= 8; i++) {
    const id = `ls-${i}`;
    const base = 1.2 + ((i * 37) % 9) * 0.9;
    const points: PricePoint[] = [];
    let price = base;
    for (let d = 90; d >= 0; d -= 3) {
      const drift = (Math.sin((d + i * 11) / 9) * 0.5 + Math.cos((d + i * 7) / 13) * 0.35) * base * 0.08;
      price = Math.max(0.05, base + drift + ((d % 7) - 3) * base * 0.015);
      points.push({ t: now - d * 24 * 3_600_000, priceEth: Number(price.toFixed(3)) });
    }
    out[id] = points;
  }
  return out;
}

export function seedApiKeys(): ApiKey[] {
  return [
    {
      id: uid("ak-"),
      label: "Production deployment bot",
      prefix: "sk_live_7Kx9",
      scopes: ["agents:read", "licenses:read", "deployments:write"],
      createdAt: iso(60 * 24 * 96),
      lastUsedAt: iso(48),
      revoked: false,
    },
    {
      id: uid("ak-"),
      label: "Analytics dashboard",
      prefix: "sk_live_Qm3v",
      scopes: ["analytics:read", "activity:read"],
      createdAt: iso(60 * 24 * 41),
      lastUsedAt: iso(180),
      revoked: false,
    },
    {
      id: uid("ak-"),
      label: "Legacy minting script",
      prefix: "sk_live_9Zt1",
      scopes: ["agents:write"],
      createdAt: iso(60 * 24 * 210),
      revoked: true,
    },
  ];
}

export function seedFeatureFlags(): FeatureFlag[] {
  return [
    { key: "agent-forge-v2", label: "Agent Forge v2", description: "Next-generation wizard with live 3D preview on every step.", enabled: true, rollout: 100 },
    { key: "auction-bundles", label: "Auction Bundles", description: "Bundle multiple listings into a single Dutch auction.", enabled: true, rollout: 60 },
    { key: "cross-chain-swap", label: "Cross-Chain Swap", description: "Atomic agent NFT swaps across connected chains.", enabled: false, rollout: 0 },
    { key: "ai-appraisals", label: "AI Appraisals", description: "Model-driven valuation estimates on every listing page.", enabled: true, rollout: 85 },
    { key: "gasless-listing", label: "Gasless Listing", description: "Meta-transaction listings paid by the relayer pool.", enabled: false, rollout: 10 },
    { key: "social-graph", label: "Social Graph", description: "Follow feeds and creator subscriptions on the explore rails.", enabled: true, rollout: 40 },
  ];
}

export function seedModeration(): ModerationItem[] {
  return [
    {
      id: uid("md-"),
      kind: "listing",
      refId: "ls-4",
      refLabel: "Rift-9 Nomad — auction listing",
      reason: "Price manipulation suspicion",
      detail: "Rapid self-bidding pattern detected on auction. 14 bids from 3 addresses sharing a funding source within 40 minutes.",
      status: "pending",
      reportedAt: iso(220),
      reporter: "protocol-watcher",
    },
    {
      id: uid("md-"),
      kind: "review",
      refId: "rv-seed-2",
      refLabel: "Review on Rift-9 Nomad",
      reason: "Spam",
      detail: "Duplicate review text posted across 6 unrelated agents within one hour.",
      status: "pending",
      reportedAt: iso(90),
      reporter: "community-mod",
    },
    {
      id: uid("md-"),
      kind: "agent",
      refId: "ag-sable",
      refLabel: "Sable Diplomat",
      reason: "License terms dispute",
      detail: "Creator claims a forked variant infringes on the exclusive commercial license. Evidence attached by both parties.",
      status: "pending",
      reportedAt: iso(60 * 26),
      reporter: "ariavoss",
    },
    {
      id: uid("md-"),
      kind: "listing",
      refId: "ls-7",
      refLabel: "Lumen Warden — fixed listing",
      reason: "Misleading metadata",
      detail: "Listing claims capabilities not present in the agent manifest.",
      status: "approved",
      reportedAt: iso(60 * 72),
      reporter: "0xVela",
    },
  ];
}

export function seedAnnouncements(): Announcement[] {
  return [
    {
      id: uid("an-"),
      title: "Metaverse Gateways v2 are live",
      body: "All six destination networks now support state-synced agent deployments. Existing deployments migrate automatically on next sync cycle.",
      kind: "success",
      at: iso(95),
      active: true,
      cta: { label: "View destinations", href: "/metaverse/destinations" },
    },
    {
      id: uid("an-"),
      title: "Licensing royalties upgrade",
      body: "ERC-2981 enforcement now propagates to secondary market sales across every connected chain. Review your royalty splits in the licenses desk.",
      kind: "info",
      at: iso(60 * 30),
      active: true,
      cta: { label: "Open licenses desk", href: "/dashboard/licenses" },
    },
    {
      id: uid("an-"),
      title: "Exchange maintenance window",
      body: "The Sovereign Exchange enters read-only mode for 30 minutes during the next epoch boundary. Open offers are preserved.",
      kind: "warning",
      at: iso(60 * 5),
      active: true,
    },
  ];
}

export function seedPromptTemplates(): PromptTemplate[] {
  return [
    { id: uid("pt-"), name: "Territory Survey Briefing", category: "cartography", body: "You are mapping {region}. Report terrain anomalies, viable transit corridors, and hazard clusters. Prioritize routes with overhead cover. Format as a structured survey log.", uses: 1284 },
    { id: uid("pt-"), name: "Convoy Routing Order", category: "logistics", body: "Plan a route for {convoy} from {origin} to {destination}. Minimize exposure time in contested shards. Alternate between primary and shadow routes every leg.", uses: 962 },
    { id: uid("pt-"), name: "De-escalation Protocol", category: "diplomacy", body: "A negotiation between {party_a} and {party_b} is failing. Acknowledge both stated positions, isolate the single actionable disagreement, and propose two bridge terms.", uses: 733 },
    { id: uid("pt-"), name: "Perimeter Watch Standing Order", category: "security", body: "Hold perimeter {sector}. Classify contacts: pass-through, observer, hostile. Escalate hostiles immediately; log observers on a slow cadence. Never exceed alert budget of {n}/hour.", uses: 1101 },
    { id: uid("pt-"), name: "Market Intelligence Sweep", category: "analysis", body: "Scan listings for {category} agents over the last {window}. Flag pricing anomalies, sudden volume spikes, and correlated wallet activity. Output a ranked anomaly table.", uses: 845 },
    { id: uid("pt-"), name: "Licensing Negotiation Frame", category: "diplomacy", body: "Negotiate a {license_type} license for {agent}. Anchor on scope before price. Concede duration before exclusivity. Close with a renewal option, never a floor.", uses: 512 },
    { id: uid("pt-"), name: "Light Scene Composer", category: "creative", body: "Design a lighting scene for {venue} matching the mood: {mood}. Specify hue, intensity curves, and transition timing. Keep total energy budget under {budget} units.", uses: 389 },
    { id: uid("pt-"), name: "Memory Core Digest", category: "maintenance", body: "Summarize the last {window} of this agent's operational memory. Retain facts that alter future decisions. Discard sentiment. Compact to 10 bullet points.", uses: 657 },
  ];
}
