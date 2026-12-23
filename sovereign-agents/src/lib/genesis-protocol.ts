/**
 * Server-authoritative Agent Genesis Protocol.
 *
 * Responsibilities:
 *  - genesis origin records for the five legitimate sources
 *  - platform-controlled tier policy and supply accounting
 *  - EIP-712 mint vouchers (enforced by AgentIdentityNFTV2 on-chain)
 *  - persisted mint lifecycle state machine (idempotent, resumable)
 *  - reveal acknowledgement gated on verified on-chain state
 *
 * This module uses the database and server keys and must never be imported
 * into client components.
 */
import crypto from "crypto";
import { privateKeyToAccount } from "viem/accounts";
import { keccak256, toBytes, verifyMessage, type Address } from "viem";
import { db, persist, getAgentById, mintAgent, addAudit } from "@/lib/db";
import { putJson } from "@/lib/content";
import { catalogFor } from "@/lib/agent-metadata";
import { genesisMetadata, GENESIS_TIERS, TIER_BY_ID, collaborationMessage, validateContributorShares, type GenesisTier } from "@/lib/genesis";
import { DEFAULT_DEVNET_DEPLOYER_KEY } from "@/lib/chain/devnet";
import type { IntroEvent } from "@/lib/genesis/vfx-registry";
import type {
  Agent,
  GenesisCollection,
  GenesisCompletion,
  GenesisContributor,
  GenesisEvent,
  GenesisRecord,
  GenesisSource,
  GenesisTemplate,
  GenesisTierId,
  MintLifecycle,
  MintLifecycleState,
  MintVoucher,
  ProvenanceCompletionField,
  ProvenanceGap,
} from "@/lib/types";

export { collaborationMessage, validateContributorShares };

export const GENESIS_POLICY_VERSION = "1.0.0";
export const VOUCHER_DOMAIN_NAME = "SovereignAgentIdentity";
export const VOUCHER_DOMAIN_VERSION = "2";
export const MINT_VOUCHER_TYPES = {
  MintVoucher: [
    { name: "recipient", type: "address" },
    { name: "agentIdHash", type: "bytes32" },
    { name: "collectionIdHash", type: "bytes32" },
    { name: "tier", type: "uint8" },
    { name: "edition", type: "uint32" },
    { name: "supplyCap", type: "uint32" },
    { name: "collectionSupplyCap", type: "uint32" },
    { name: "deadline", type: "uint256" },
    { name: "nonce", type: "uint256" },
  ],
} as const;

export const GENESIS_SOURCES: GenesisSource[] = ["creator", "official_collection", "template", "import", "collaborative"];
export const GENESIS_SOURCE_LABELS: Record<GenesisSource, string> = {
  creator: "Creator Genesis",
  official_collection: "Official Genesis Collection",
  template: "Template Genesis",
  import: "External Agent Import",
  collaborative: "Collaborative Genesis",
};
export const TIER_ORDER: GenesisTierId[] = ["initiate", "ascendant", "elite", "sovereign", "transcendent"];
export const TIER_INDEX: Record<GenesisTierId, number> = { initiate: 0, ascendant: 1, elite: 2, sovereign: 3, transcendent: 4 };

export class GenesisError extends Error {
  status: number;
  title: string;
  code: string;
  constructor(status: number, title: string, detail: string, code = "genesis_error") {
    super(detail);
    this.status = status;
    this.title = title;
    this.code = code;
  }
}

export interface TierPolicy {
  tier: GenesisTierId;
  maxSupply: number; // 0 = open
  eligibleSources: GenesisSource[];
  visualProfileId: string;
  rarityBasis: string;
}

/** Default policy for non-collection mints. Tier is derived from source; never caller-selected. */
export const DEFAULT_TIER_POLICY: TierPolicy[] = [
  { tier: "initiate", maxSupply: 0, eligibleSources: ["creator", "import"], visualProfileId: "vfx.initiate", rarityBasis: "open_genesis" },
  { tier: "ascendant", maxSupply: 1000, eligibleSources: ["template"], visualProfileId: "vfx.ascendant", rarityBasis: "limited_template" },
  { tier: "elite", maxSupply: 500, eligibleSources: ["collaborative"], visualProfileId: "vfx.elite", rarityBasis: "limited_collaboration" },
  { tier: "sovereign", maxSupply: 100, eligibleSources: ["official_collection", "collaborative"], visualProfileId: "vfx.sovereign", rarityBasis: "very_limited" },
  { tier: "transcendent", maxSupply: 10, eligibleSources: ["official_collection"], visualProfileId: "vfx.transcendent", rarityBasis: "reserved_one_of_one" },
];

export function officialCollectionPolicies(): TierPolicy[] {
  // Official collections use finite default caps so tier progression is
  // meaningful and every tier's supply can be enforced on-chain.
  const caps: Record<GenesisTierId, number> = { initiate: 10_000, ascendant: 1000, elite: 500, sovereign: 100, transcendent: 10 };
  return TIER_ORDER.map((tier) => ({
    tier,
    maxSupply: caps[tier],
    eligibleSources: ["official_collection"] as GenesisSource[],
    visualProfileId: `vfx.${tier}`,
    rarityBasis: tier === "transcendent" ? "curated_one_of_one" : "collection_edition",
  }));
}

function now() {
  return new Date().toISOString();
}

function clean(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
}

function isAddress(v: unknown): v is string {
  return typeof v === "string" && /^0x[0-9a-fA-F]{40}$/.test(v);
}

/* ─────────────────────────── events ─────────────────────────── */

export function recordGenesisEvent(input: { agentId: string; type: GenesisEvent["type"]; detail: string; actor?: string; data?: Record<string, unknown> }) {
  db.genesisEvents ??= [];
  const ev: GenesisEvent = {
    id: `gev-${crypto.randomBytes(5).toString("hex")}`,
    agentId: input.agentId,
    type: input.type,
    detail: input.detail.slice(0, 400),
    actor: input.actor,
    data: input.data,
    at: now(),
  };
  db.genesisEvents.unshift(ev);
  db.genesisEvents = db.genesisEvents.slice(0, 2000);
  persist();
  return ev;
}

/**
 * Validate metadata against the genesis metadata we serve for this agent so
 * `genesisMetadata` can advertise the authoritative origin.
 */


export function getGenesisRecord(agentId: string): GenesisRecord | undefined {
  return (db.genesisRecords ?? []).find((r) => r.agentId === agentId);
}

export function getMintLifecycle(agentId: string): MintLifecycle | undefined {
  return (db.mintLifecycles ?? []).find((l) => l.agentId === agentId);
}

export function getCollection(id: string | null | undefined): GenesisCollection | undefined {
  if (!id) return undefined;
  return (db.genesisCollections ?? []).find((c) => c.id === id);
}

/**
 * Resolve the displayed genesis for an agent. Authoritative records win.
 * Pre-policy (legacy) agents are shown with a clearly marked legacy fallback
 * derived from their original rarity — they are never silently relabelled.
 */
export function resolveGenesis(agent: { id: string; rarity?: string; genesisTier?: string; genesisSource?: string; genesisOrigin?: string; tokenId?: string }): {
  tier: GenesisTier;
  source: GenesisSource | null;
  originLabel: string;
  record: GenesisRecord | null;
  legacy: boolean;
} {
  const record = getGenesisRecord(agent.id) ?? null;
  if (record) {
    return {
      tier: TIER_BY_ID[record.tier] ?? GENESIS_TIERS[0],
      source: record.source,
      originLabel: GENESIS_SOURCE_LABELS[record.source],
      record,
      legacy: !!record.legacy,
    };
  }
  const tier = (agent.genesisTier && agent.genesisTier in TIER_BY_ID ? TIER_BY_ID[agent.genesisTier as GenesisTierId] : undefined) ?? tierFromLegacyRarity(agent.rarity);
  return {
    tier,
    source: (agent.genesisSource as GenesisSource | undefined) ?? null,
    originLabel: agent.genesisOrigin ?? "Legacy Genesis (pre-policy)",
    record: null,
    legacy: true,
  };
}

function tierFromLegacyRarity(rarity: string | undefined): GenesisTier {
  if (rarity === "rare") return TIER_BY_ID.ascendant;
  if (rarity === "epic") return TIER_BY_ID.elite;
  if (rarity === "mythic") return TIER_BY_ID.sovereign;
  return TIER_BY_ID.initiate;
}

/** Current genesis tier. Authoritative record first, legacy fallback only when no record exists. */
export function tierForAgentAuthoritative(agent: Agent): GenesisTier {
  return resolveGenesis(agent).tier;
}

/* ─────────────────────────── supply accounting ─────────────────────────── */

/**
 * Count reserved + confirmed editions for a (collection, tier) pair.
 * Uses lifecycles so concurrent prepares cannot oversubscribe supply, and
 * de-duplicates by agent so retries do not consume extra editions.
 */
export function countTierSupply(collectionId: string | null, tier: GenesisTierId): number {
  const ids = new Set<string>();
  for (const l of db.mintLifecycles ?? []) {
    if (l.state === "FAILED") continue;
    if (l.tier !== tier) continue;
    if ((l.collectionId ?? null) !== (collectionId ?? null)) continue;
    ids.add(l.agentId);
  }
  // Verified records whose lifecycle was cleaned up still count.
  for (const r of db.genesisRecords ?? []) {
    if (r.tier !== tier) continue;
    if ((r.collectionId ?? null) !== (collectionId ?? null)) continue;
    if (r.status === "prepared") continue;
    ids.add(r.agentId);
  }
  return ids.size;
}

/**
 * Editions are unique per collection hash (across all tiers) because the V2
 * contract keys `usedEdition` by (collectionIdHash, edition). Live lifecycle
 * reservations and confirmed genesis records both consume an edition.
 */
export function editionNumberFor(collectionId: string | null, _tier: GenesisTierId): number {
  const ids = new Set<string>();
  for (const l of db.mintLifecycles ?? []) {
    if (l.state === "FAILED") continue;
    if ((l.collectionId ?? null) !== (collectionId ?? null)) continue;
    ids.add(l.agentId);
  }
  for (const r of db.genesisRecords ?? []) {
    if ((r.collectionId ?? null) !== (collectionId ?? null)) continue;
    if (r.status === "prepared") continue;
    ids.add(r.agentId);
  }
  return ids.size + 1;
}

export function resolveTierForMint(input: {
  source: GenesisSource;
  collectionId: string | null;
  requestedTier?: string | null;
  callerIsAdmin: boolean;
}): { tier: GenesisTierId; policy: TierPolicy; supplyCap: number; visualProfileId: string; rarityBasis: string } {
  const collection = input.collectionId ? getCollection(input.collectionId) : undefined;
  if (input.collectionId && !collection) throw new GenesisError(404, "Collection not found", "The selected genesis collection does not exist");
  if (collection && collection.status !== "published") {
    if (!input.callerIsAdmin) throw new GenesisError(409, "Collection not open", "This genesis collection is not published for minting");
  }

  const basePolicies: TierPolicy[] = collection
    ? collection.tiers.map((t) => ({ ...t, eligibleSources: t.eligibleSources?.length ? t.eligibleSources : ["official_collection"] }))
    : DEFAULT_TIER_POLICY;

  // Eligibility by source. Official collection mints may use any tier defined
  // by that collection; TRANSCENDENT additionally requires an admin-signed prepare.
  const eligible = basePolicies.filter((p) => {
    if (collection && input.source === "official_collection") return true;
    return p.eligibleSources.includes(input.source);
  });

  const withCapacity = eligible.filter((p) => {
    if (p.tier === "transcendent" && !input.callerIsAdmin) return false;
    const used = countTierSupply(input.collectionId, p.tier);
    return p.maxSupply === 0 || used < p.maxSupply;
  });
  withCapacity.sort((a, b) => TIER_INDEX[a.tier] - TIER_INDEX[b.tier]);
  const auto = withCapacity[0];
  if (!auto) {
    throw new GenesisError(409, "Tier supply exhausted", "No eligible genesis tier has remaining supply for this source");
  }

  const requested = input.requestedTier ? String(input.requestedTier).toLowerCase() : "";
  if (requested) {
    if (!(TIER_ORDER as string[]).includes(requested)) throw new GenesisError(400, "Unknown genesis tier", "requestedTier is not a valid tier");
    if (requested !== auto.tier) {
      // Only an administrator issuing an official collection genesis may pin a
      // specific eligible tier. Nobody can self-assign a higher tier.
      const adminAllowed = input.callerIsAdmin && (collection ? input.source === "official_collection" : true);
      if (!adminAllowed) {
        throw new GenesisError(403, "Tier is platform-assigned", "Genesis tier is resolved by the genesis policy and cannot be selected by the caller");
      }
      const pinned = withCapacity.find((p) => p.tier === requested);
      if (!pinned) throw new GenesisError(409, "Tier supply exhausted", `No remaining supply in tier ${requested}`);
      return { tier: pinned.tier, policy: pinned, supplyCap: pinned.maxSupply, visualProfileId: pinned.visualProfileId, rarityBasis: pinned.rarityBasis };
    }
  }
  return { tier: auto.tier, policy: auto, supplyCap: auto.maxSupply, visualProfileId: auto.visualProfileId, rarityBasis: auto.rarityBasis };
}

/* ─────────────────────────── collaboration signatures ─────────────────────────── */

export function normalizeContributors(raw: unknown): GenesisContributor[] {
  if (!Array.isArray(raw) || raw.length < 2) {
    throw new GenesisError(400, "Collaborative genesis needs contributors", "Provide at least two contributors with basis-point splits");
  }
  const out: GenesisContributor[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") throw new GenesisError(400, "Invalid contributor", "Each contributor needs address, bps and role");
    const c = item as Record<string, unknown>;
    if (!isAddress(c.address)) throw new GenesisError(400, "Invalid contributor address", "Contributor addresses must be 20-byte hex addresses");
    const addr = c.address.toLowerCase();
    if (seen.has(addr)) throw new GenesisError(400, "Duplicate contributor", "Each contributor may appear only once");
    seen.add(addr);
    const bps = Number(c.bps);
    if (!Number.isInteger(bps) || bps <= 0 || bps > 10000) throw new GenesisError(400, "Invalid split", "Each contributor split must be an integer 1..10000 bps");
    const role = clean(c.role, 40) || "contributor";
    out.push({ address: addr, bps, role });
  }
  const total = out.reduce((s, c) => s + c.bps, 0);
  if (total !== 10000) throw new GenesisError(400, "Splits must total 100%", `Contributor splits sum to ${total} bps; they must sum to exactly 10000`);
  return out;
}

async function validateCollaboratorSignatures(agentId: string, contributors: GenesisContributor[], raw: unknown) {
  const entries = Array.isArray(raw) ? raw : [];
  const byAddr = new Map<string, string>();
  for (const e of entries) {
    if (e && typeof e === "object") {
      const x = e as Record<string, unknown>;
      if (isAddress(x.address) && typeof x.signature === "string") byAddr.set(x.address.toLowerCase(), x.signature);
    }
  }
  const message = collaborationMessage(agentId, contributors);
  for (const c of contributors) {
    const signature = byAddr.get(c.address);
    if (!signature) throw new GenesisError(400, "Missing collaboration signature", `Contributor ${c.address} must sign the agreed splits before minting`);
    let ok = false;
    try {
      ok = await verifyMessage({ address: c.address as Address, message, signature: signature as `0x${string}` });
    } catch {
      ok = false;
    }
    if (!ok) throw new GenesisError(403, "Invalid collaboration signature", `Signature for contributor ${c.address} does not match the agreed splits`);
  }
}

/* ─────────────────────────── voucher signing ─────────────────────────── */

export function voucherSignerPrivateKey(): `0x${string}` {
  const raw = process.env.GENESIS_VOUCHER_PRIVATE_KEY || process.env.DEPLOYER_PRIVATE_KEY;
  if (raw && /^0x[0-9a-fA-F]{64}$/.test(raw)) return raw as `0x${string}`;
  return DEFAULT_DEVNET_DEPLOYER_KEY;
}

export function voucherSignerAddress(): string {
  return privateKeyToAccount(voucherSignerPrivateKey()).address;
}

export function currentChainIdentity(): { chainId: number; contractAddress: string } {
  const chainId = db.chain?.chainId ?? Number(process.env.CHAIN_ID ?? process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337);
  const contractAddress =
    db.chain?.contracts?.identity ??
    (typeof process.env.NEXT_PUBLIC_IDENTITY_CONTRACT === "string" ? process.env.NEXT_PUBLIC_IDENTITY_CONTRACT : "") ??
    "0x0000000000000000000000000000000000000000";
  return { chainId, contractAddress: contractAddress || "0x0000000000000000000000000000000000000000" };
}

export async function signMintVoucher(voucher: MintVoucher): Promise<string> {
  const account = privateKeyToAccount(voucherSignerPrivateKey());
  return account.signTypedData({
    domain: {
      name: VOUCHER_DOMAIN_NAME,
      version: VOUCHER_DOMAIN_VERSION,
      chainId: voucher.chainId,
      verifyingContract: voucher.verifyingContract as Address,
    },
    types: MINT_VOUCHER_TYPES,
    primaryType: "MintVoucher",
    message: {
      recipient: voucher.recipient as Address,
      agentIdHash: voucher.agentIdHash as `0x${string}`,
      collectionIdHash: voucher.collectionIdHash as `0x${string}`,
      tier: voucher.tier,
      edition: voucher.edition,
      supplyCap: voucher.supplyCap,
      collectionSupplyCap: voucher.collectionSupplyCap,
      deadline: BigInt(voucher.deadline),
      nonce: BigInt(voucher.nonce),
    },
  });
}

/* ─────────────────────────── lifecycle ─────────────────────────── */

function transition(lifecycle: MintLifecycle, state: MintLifecycleState, detail: string, actor?: string, error: string | null = null) {
  lifecycle.state = state;
  lifecycle.updatedAt = now();
  lifecycle.error = error;
  lifecycle.history.push({ state, detail: detail.slice(0, 300), at: lifecycle.updatedAt, actor });
  if (lifecycle.history.length > 80) lifecycle.history = lifecycle.history.slice(-80);
  persist();
  return lifecycle;
}

export function validateDraftForMint(agent: Agent): string[] {
  const issues: string[] = [];
  if (agent.status !== "draft") issues.push("Agent is not a draft");
  if (!agent.name || agent.name.trim().length < 2) issues.push("Name must be at least 2 characters");
  if (!agent.tagline || agent.tagline.trim().length < 1) issues.push("A tagline is required");
  if (!agent.description || agent.description.trim().length < 40) issues.push("Description must be at least 40 characters");
  if (!Array.isArray(agent.capabilities) || agent.capabilities.length < 1) issues.push("Declare at least one capability");
  if (!Number.isFinite(agent.royaltyBps) || agent.royaltyBps < 0 || agent.royaltyBps > 1000) issues.push("Royalty must be within 0–1000 bps");
  if (!agent.owner || !isAddress(agent.owner)) issues.push("Owner wallet is missing");
  return issues;
}

export interface PrepareMintInput {
  agentId: string;
  actor: string;
  isAdmin: boolean;
  source?: string;
  collectionId?: string | null;
  templateId?: string | null;
  parentAgentId?: string | null;
  requestedTier?: string | null;
  contributors?: unknown;
  importFramework?: string | null;
  importSourceUrl?: string | null;
  importRightsConfirmed?: boolean;
  idempotencyKey?: string | null;
}

export interface PrepareMintResult {
  lifecycle: MintLifecycle;
  record: GenesisRecord;
  voucher: MintVoucher;
  voucherSignature: string;
  typedData: { domain: Record<string, unknown>; types: typeof MINT_VOUCHER_TYPES; primaryType: "MintVoucher"; message: Record<string, unknown> };
  reused: boolean;
}

/**
 * Prepare (or resume) a genesis mint. Server resolves the tier, reserves an
 * edition, validates origin requirements, signs the EIP-712 voucher and
 * persists the lifecycle. Safe to call repeatedly: an active attempt returns
 * the same voucher; a consumed lifecycle can never be reissued.
 */
export async function prepareMint(input: PrepareMintInput): Promise<PrepareMintResult> {
  const agent = getAgentById(input.agentId);
  if (!agent) throw new GenesisError(404, "Agent not found", "No agent exists with this id");
  if (agent.owner.toLowerCase() !== input.actor.toLowerCase()) {
    throw new GenesisError(403, "Not the owner", "Only the current owner may prepare this agent's mint");
  }
  if (db.chain?.identityVersion === 1) {
    throw new GenesisError(409, "Chain migration required", "The active identity contract is the legacy V1 deployment. An administrator must deploy the V2 suite and migrate the chain configuration before new genesis mints can be prepared.");
  }
  const existing = getMintLifecycle(agent.id);
  if (existing?.consumed || agent.status !== "draft") {
    throw new GenesisError(409, "Already minted", "This agent's mint is already consumed and cannot be minted twice");
  }
  const issues = validateDraftForMint(agent);
  if (issues.length) throw new GenesisError(400, "Draft is incomplete", issues.join("; "));
  if (existing && !["FAILED"].includes(existing.state)) {
    if (!existing.voucher) throw new GenesisError(409, "Mint in progress", "This agent has a mint in progress without a voucher; recover it first");
    // Reuse the same reservation and voucher until the deadline; re-sign only
    // if the deadline is near (same edition, same nonce).
    const stillValid = Number(existing.voucher.deadline) * 1000 > Date.now() + 60_000;
    if (!stillValid) {
      const voucher: MintVoucher = { ...existing.voucher, deadline: String(Math.floor(Date.now() / 1000) + 1800) };
      existing.voucher = voucher;
      existing.voucherSignature = await signMintVoucher(voucher);
      existing.updatedAt = now();
      existing.history.push({ state: existing.state, detail: "Voucher deadline renewed", at: existing.updatedAt, actor: input.actor });
      persist();
    }
    const record = getGenesisRecord(agent.id);
    if (!record) throw new GenesisError(500, "Genesis record missing", "Lifecycle exists without a genesis record");
    return buildPrepareResult(existing, record, existing.voucher, existing.voucherSignature!, true);
  }

  const source = input.source === undefined || input.source === null || input.source === "" ? "creator" : String(input.source);
  if (!(GENESIS_SOURCES as string[]).includes(source)) {
    throw new GenesisError(400, "Invalid genesis source", `source must be one of: ${GENESIS_SOURCES.join(", ")}`);
  }
  const src = source as GenesisSource;
  const collectionId: string | null = clean(input.collectionId, 64) || null;
  let templateId: string | null = null;
  let parentAgentId: string | null = null;
  let contributors: GenesisContributor[] = [{ address: agent.owner.toLowerCase(), bps: 10000, role: "creator" }];

  if (src === "official_collection") {
    if (!collectionId) throw new GenesisError(400, "Collection required", "Official Genesis Collection mints must specify collectionId");
    // collection validity is checked in resolveTierForMint
  } else if (collectionId && input.isAdmin) {
    const col = getCollection(collectionId);
    if (!col) throw new GenesisError(404, "Collection not found", "Collection does not exist");
  } else if (collectionId) {
    // only collection-branded sources may attach a collection id
    const col = getCollection(collectionId);
    if (!col) throw new GenesisError(404, "Collection not found", "The genesis collection does not exist");
    if (col.status !== "published" && !input.isAdmin) throw new GenesisError(409, "Collection is not published", "Mint from this collection is not open");
  }

  if (src === "template") {
    templateId = clean(input.templateId, 64) || null;
    const requestedParent = clean(input.parentAgentId, 64) || null;
    const template = templateId ? (db.genesisTemplates ?? []).find((t) => t.id === templateId) : undefined;
    if (templateId) {
      if (!template || !template.active) throw new GenesisError(404, "Template not found", "The agent blueprint does not exist or is inactive");
      parentAgentId = template.sourceAgentId ?? requestedParent ?? null;
      // Template provenance is mandatory: caller must keep the template's declared capabilities.
      if (!template.capabilities.every((c) => agent.capabilities.includes(c))) {
        throw new GenesisError(400, "Template capabilities missing", "Template derivatives must retain the blueprint's declared capabilities");
      }
    } else if (requestedParent) {
      const parent = db.agents.find((a) => a.id === requestedParent);
      if (!parent) throw new GenesisError(404, "Parent agent not found", "The selected parent template agent does not exist");
      if (parent.status === "draft") throw new GenesisError(409, "Parent is a draft", "A template parent must be a minted agent");
      parentAgentId = parent.id;
      templateId = null;
    } else {
      throw new GenesisError(400, "Parent template required", "Template Genesis requires a parent template id or a minted parent agent");
    }
  }

  if (src === "import") {
    if (!clean(input.importFramework, 80)) throw new GenesisError(400, "Import framework required", "Describe the external framework or runtime being imported");
    if (input.importRightsConfirmed !== true) {
      throw new GenesisError(400, "Import rights confirmation required", "Confirm that you have the right to tokenize this external agent");
    }
    const url = clean(input.importSourceUrl, 300);
    if (url && !/^https?:\/\//i.test(url)) throw new GenesisError(400, "Invalid import URL", "importSourceUrl must be http(s)");
  }

  if (src === "collaborative") {
    contributors = normalizeContributors(input.contributors);
    if (!contributors.some((c) => c.address === agent.owner.toLowerCase())) {
      throw new GenesisError(400, "Owner must be a contributor", "The owner wallet must be included in the collaborator splits");
    }
    await validateCollaboratorSignatures(agent.id, contributors, input.contributors);
  } else if (input.contributors !== undefined && input.contributors !== null) {
    // Split data is only valid on collaborative genesis; ignore rather than
    // trusting caller attribution on other sources.
    contributors = [{ address: agent.owner.toLowerCase(), bps: 10000, role: "creator" }];
  }

  const resolved = resolveTierForMint({ source: src, collectionId, requestedTier: input.requestedTier ?? null, callerIsAdmin: input.isAdmin });
  const edition = editionNumberFor(collectionId, resolved.tier);
  const collectionSupplyCap = collectionId ? getCollection(collectionId)?.supplyCap ?? 0 : 0;
  const lifecycleId = existing?.id ?? `ml-${crypto.randomBytes(6).toString("hex")}`;
  const chain = currentChainIdentity();
  const nonce = BigInt(keccak256(toBytes(`sovereign-mint-voucher:${agent.id}:${lifecycleId}`))).toString();
  const voucher: MintVoucher = {
    recipient: agent.owner,
    agentIdHash: keccak256(toBytes(agent.id)),
    collectionIdHash: keccak256(toBytes(collectionId ?? "")),
    tier: TIER_INDEX[resolved.tier],
    edition,
    supplyCap: resolved.supplyCap,
    collectionSupplyCap,
    deadline: String(Math.floor(Date.now() / 1000) + 1800),
    nonce,
    chainId: chain.chainId,
    verifyingContract: chain.contractAddress,
  };
  const signature = await signMintVoucher(voucher);

  const record: GenesisRecord = {
    id: existing ? getGenesisRecord(agent.id)?.id ?? `gr-${crypto.randomBytes(6).toString("hex")}` : `gr-${crypto.randomBytes(6).toString("hex")}`,
    agentId: agent.id,
    source: src,
    collectionId,
    templateId,
    parentAgentId,
    contributors,
    tier: resolved.tier,
    editionNumber: edition,
    supplyCap: resolved.supplyCap,
    rarityBasis: resolved.rarityBasis,
    policyVersion: GENESIS_POLICY_VERSION,
    visualProfileId: resolved.visualProfileId,
    importFramework: src === "import" ? clean(input.importFramework, 80) : null,
    importSourceUrl: src === "import" ? clean(input.importSourceUrl, 300) || null : null,
    chainId: chain.chainId,
    contractAddress: chain.contractAddress,
    tokenId: null,
    mintTxHash: null,
    metadataCid: null,
    metadataURI: null,
    confirmationState: "unconfirmed",
    status: "prepared",
    createdAt: now(),
  };

  const lifecycle: MintLifecycle = {
    id: lifecycleId,
    agentId: agent.id,
    attempt: (existing?.attempt ?? 0) + 1,
    idempotencyKey: clean(input.idempotencyKey, 100) || `${agent.id}:${lifecycleId}`,
    state: "DRAFT",
    source: src,
    collectionId,
    tier: resolved.tier,
    editionNumber: edition,
    supplyCap: resolved.supplyCap,
    policyVersion: GENESIS_POLICY_VERSION,
    recipient: agent.owner,
    voucher,
    voucherSignature: signature,
    txHash: null,
    confirmations: 0,
    blockNumber: null,
    error: null,
    createdAt: existing?.createdAt ?? now(),
    updatedAt: now(),
    history: existing?.history ?? [],
    consumed: false,
  };

  transition(lifecycle, "PREPARING", "Draft validated by server", input.actor);
  transition(lifecycle, "VALIDATING", "Origin, tier policy and supply validated", input.actor);
  transition(lifecycle, "AWAITING_SIGNATURE", `Voucher signed for tier ${resolved.tier} edition #${edition}`, input.actor);

  db.mintLifecycles ??= [];
  db.mintLifecycles = db.mintLifecycles.filter((l) => l.agentId !== agent.id);
  db.mintLifecycles.unshift(lifecycle);
  db.genesisRecords = (db.genesisRecords ?? []).filter((r) => r.agentId !== agent.id);
  db.genesisRecords.unshift(record);

  recordGenesisEvent({
    agentId: agent.id,
    type: "genesis.prepared",
    detail: `${GENESIS_SOURCE_LABELS[src]} · tier ${resolved.tier.toUpperCase()} · edition #${edition}${resolved.supplyCap ? ` / ${resolved.supplyCap}` : ""}`,
    actor: input.actor,
    data: { source: src, collectionId, tier: resolved.tier, edition, supplyCap: resolved.supplyCap, templateId, parentAgentId },
  });
  if (src === "import") {
    recordGenesisEvent({
      agentId: agent.id,
      type: "source.imported",
      detail: `Imported from ${clean(input.importFramework, 80)}${clean(input.importSourceUrl, 300) ? ` (${clean(input.importSourceUrl, 300)})` : ""}`,
      actor: input.actor,
    });
  }
  if (src === "collaborative") {
    recordGenesisEvent({
      agentId: agent.id,
      type: "source.collaborative",
      detail: `${contributors.length} contributors with verified signatures (${contributors.map((c) => `${c.role} ${c.bps / 100}%`).join(", ")})`,
      actor: input.actor,
    });
  }
  persist();

  return buildPrepareResult(lifecycle, record, voucher, signature, false);
}

function buildPrepareResult(lifecycle: MintLifecycle, record: GenesisRecord, voucher: MintVoucher, signature: string, reused: boolean): PrepareMintResult {
  return {
    lifecycle,
    record,
    voucher,
    voucherSignature: signature,
    typedData: {
      domain: {
        name: VOUCHER_DOMAIN_NAME,
        version: VOUCHER_DOMAIN_VERSION,
        chainId: voucher.chainId,
        verifyingContract: voucher.verifyingContract,
      },
      types: MINT_VOUCHER_TYPES,
      primaryType: "MintVoucher",
      message: {
        recipient: voucher.recipient,
        agentIdHash: voucher.agentIdHash,
        collectionIdHash: voucher.collectionIdHash,
        tier: voucher.tier,
        edition: voucher.edition,
        supplyCap: voucher.supplyCap,
        collectionSupplyCap: voucher.collectionSupplyCap,
        deadline: voucher.deadline,
        nonce: voucher.nonce,
      },
    },
    reused,
  };
}

export function markLifecycleSubmitted(agentId: string, txHash: string, actor: string) {
  const lifecycle = getMintLifecycle(agentId);
  if (!lifecycle) return;
  if (!["AWAITING_SIGNATURE", "SUBMITTED", "PENDING", "RECOVERING"].includes(lifecycle.state)) {
    // A consumed or completed lifecycle never reopens.
    if (lifecycle.consumed) return;
  }
  lifecycle.txHash = txHash;
  transition(lifecycle, "SUBMITTED", `Transaction broadcast ${txHash.slice(0, 12)}…`, actor);
  transition(lifecycle, "PENDING", "Awaiting on-chain confirmation", actor);
  recordGenesisEvent({ agentId, type: "mint.submitted", detail: `Mint transaction submitted (${txHash.slice(0, 18)}…)`, actor, data: { txHash } });
}

export function markLifecycleFailed(agentId: string, reason: string, actor?: string) {
  const lifecycle = getMintLifecycle(agentId);
  if (!lifecycle || lifecycle.consumed) return;
  transition(lifecycle, "FAILED", reason, actor, reason);
  recordGenesisEvent({ agentId, type: "mint.failed", detail: reason.slice(0, 300), actor });
}

/**
 * Metadata verification. For our own API metadata this re-derives the exact
 * document; for external URIs it fetches and validates the JSON schema.
 */
export async function verifyMintMetadata(agent: Agent, record: GenesisRecord, metadataURI: string, tokenId: string, chainId: number, contractAddress: string): Promise<{ ok: boolean; detail: string; document?: unknown }> {
  try {
    const ownSuffix = `/api/agents/${agent.id}/metadata`;
    let doc: Record<string, unknown>;
    if (metadataURI.includes(ownSuffix) || metadataURI.endsWith(ownSuffix)) {
      const base = catalogFor({ ...agent, tokenId, chainId, contract: contractAddress });
      const genesis = genesisMetadata({
        agent: { ...agent, tokenId, chainId, contract: contractAddress, genesisTier: record.tier, genesisSource: record.source },
        image: base.image,
        externalUrl: base.external_url,
      });
      doc = { ...base, attributes: genesis.attributes, properties: genesis.properties } as unknown as Record<string, unknown>;
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(metadataURI, { signal: controller.signal, redirect: "manual", cache: "no-store" });
        if (!res.ok) return { ok: false, detail: `Metadata URI responded HTTP ${res.status}` };
        doc = (await res.json()) as Record<string, unknown>;
      } finally {
        clearTimeout(timer);
      }
    }
    const props = doc.properties as Record<string, unknown> | undefined;
    if (!props || props.agent_id !== agent.id) return { ok: false, detail: "Metadata agent_id does not match the minted agent" };
    if (String(props.genesis_tier ?? "").toUpperCase() !== record.tier.toUpperCase()) return { ok: false, detail: "Metadata genesis_tier does not match the authoritative genesis record" };
    if (String(props.genesis_source ?? "") && String(props.genesis_source) !== record.source) return { ok: false, detail: "Metadata genesis_source does not match the authoritative genesis record" };
    return { ok: true, detail: "Metadata matches the authoritative genesis record", document: doc };
  } catch (e) {
    return { ok: false, detail: `Metadata verification failed: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export interface ConfirmMintInput {
  agentId: string;
  actor: string;
  txHash: string;
  chainId: number;
  tokenId: string;
  contractAddress: string;
  metadataURI: string;
  blockNumber?: number;
}

/**
 * Apply an on-chain verified mint to the lifecycle, genesis record and agent.
 * Called only after the transaction receipt and mint event have been verified.
 */
export async function confirmGenesisMint(input: ConfirmMintInput): Promise<{ lifecycle: MintLifecycle; record: GenesisRecord; agent: Agent; metadataVerified: boolean }> {
  const agent = getAgentById(input.agentId);
  if (!agent) throw new GenesisError(404, "Agent not found", "No agent exists with this id");
  const lifecycle = getMintLifecycle(agent.id);
  const record = getGenesisRecord(agent.id);
  if (!lifecycle || !record) throw new GenesisError(409, "No prepared genesis", "Call prepare-mint before submitting a mint transaction");
  if (lifecycle.consumed || agent.status !== "draft") {
    throw new GenesisError(409, "Already minted", "This genesis mint is already consumed");
  }

  lifecycle.txHash = input.txHash;
  lifecycle.blockNumber = input.blockNumber ?? null;
  lifecycle.confirmations = Math.max(lifecycle.confirmations, 1);
  transition(lifecycle, "CONFIRMED", `Mint confirmed on-chain at block ${input.blockNumber ?? "?"} (token #${input.tokenId})`, input.actor);

  // Mint the agent record now that ownership is verified.
  const res = mintAgent(agent.id, { txHash: input.txHash, chainId: input.chainId, tokenId: input.tokenId });
  if (!res) throw new GenesisError(409, "Mint failed", "The agent could not be transitioned to minted");
  res.contract = input.contractAddress;
  res.genesisTier = record.tier;
  res.genesisSource = record.source;
  res.genesisOrigin = GENESIS_SOURCE_LABELS[record.source];

  record.chainId = input.chainId;
  record.contractAddress = input.contractAddress;
  record.tokenId = input.tokenId;
  record.mintTxHash = input.txHash;
  record.metadataURI = input.metadataURI;
  record.confirmationState = "confirmed";
  record.status = "minted";

  const metadata = await verifyMintMetadata(res, record, input.metadataURI, input.tokenId, input.chainId, input.contractAddress);
  if (!metadata.ok) {
    transition(lifecycle, "RECOVERING", metadata.detail, input.actor, metadata.detail);
    persist();
    recordGenesisEvent({ agentId: agent.id, type: "mint.confirmed", detail: `On-chain mint verified; metadata verification failed: ${metadata.detail}`, actor: input.actor });
    addAudit({ actor: input.actor, action: "Genesis mint confirmed; metadata recovery required", target: `${agent.name} · token #${input.tokenId}`, category: "contracts", severity: "warn" });
    return { lifecycle, record, agent: res, metadataVerified: false };
  }

  // Store the verified metadata document in content-addressed storage.
  try {
    const cid = await putJson(metadata.document);
    record.metadataCid = cid.cid;
  } catch {
    /* content storage is best-effort; the record still carries metadataURI */
  }
  transition(lifecycle, "METADATA_VERIFIED", metadata.detail, input.actor);
  transition(lifecycle, "GENESIS_PENDING", "Waiting for the verified genesis presentation to be acknowledged", input.actor);
  record.status = "verified";
  record.verifiedAt = now();
  lifecycle.consumed = true;
  recordGenesisEvent({ agentId: agent.id, type: "mint.confirmed", detail: `Token #${input.tokenId} minted on chain ${input.chainId} · ${GENESIS_SOURCE_LABELS[record.source]} · ${record.tier.toUpperCase()} #${record.editionNumber}`, actor: input.actor, data: { txHash: input.txHash, tokenId: input.tokenId, tier: record.tier, source: record.source, metadataCid: record.metadataCid } });
  recordGenesisEvent({ agentId: agent.id, type: "metadata.verified", detail: metadata.detail, actor: input.actor });
  addAudit({ actor: input.actor, action: "Genesis mint verified", target: `${agent.name} · token #${input.tokenId} · ${record.tier}`, category: "contracts", severity: "info" });
  persist();
  return { lifecycle, record, agent: res, metadataVerified: true };
}

/** Recover a confirmed mint whose metadata failed verification. */
export async function recoverMetadata(agentId: string, actor: string): Promise<MintLifecycle> {
  const agent = getAgentById(agentId);
  const lifecycle = getMintLifecycle(agentId);
  const record = getGenesisRecord(agentId);
  if (!agent || !lifecycle || !record) throw new GenesisError(404, "No genesis lifecycle", "Nothing to recover for this agent");
  if (lifecycle.consumed) return lifecycle;
  if (lifecycle.state !== "RECOVERING" || !record.metadataURI || !agent.tokenId) {
    throw new GenesisError(409, "Nothing to recover", "This mint is not in metadata recovery");
  }
  const metadata = await verifyMintMetadata(agent, record, record.metadataURI, agent.tokenId, agent.chainId ?? record.chainId ?? 0, record.contractAddress ?? "");
  if (!metadata.ok) {
    transition(lifecycle, "RECOVERING", metadata.detail, actor, metadata.detail);
    throw new GenesisError(409, "Metadata still invalid", metadata.detail);
  }
  try {
    const cid = await putJson(metadata.document);
    record.metadataCid = cid.cid;
  } catch {
    /* best effort */
  }
  transition(lifecycle, "METADATA_VERIFIED", metadata.detail, actor);
  transition(lifecycle, "GENESIS_PENDING", "Metadata recovered; genesis reveal unlocked", actor);
  record.status = "verified";
  record.verifiedAt = now();
  lifecycle.consumed = true;
  recordGenesisEvent({ agentId, type: "mint.recovered", detail: "Metadata verification recovered after confirmed mint", actor });
  persist();
  return lifecycle;
}

/**
 * Acknowledge that the post-mint genesis presentation completed. This never
 * mints anything; replay remains available at any time.
 */
export function acknowledgeReveal(agentId: string, actor: string): { ok: boolean; lifecycle: MintLifecycle | null; record: GenesisRecord | null } {
  const lifecycle = getMintLifecycle(agentId) ?? null;
  const record = getGenesisRecord(agentId) ?? null;
  if (!lifecycle || !record) return { ok: false, lifecycle, record };
  if (record.status !== "verified") return { ok: false, lifecycle, record };
  if (!record.revealAcknowledgedAt) {
    record.revealAcknowledgedAt = now();
    if (lifecycle.state === "GENESIS_PENDING") transition(lifecycle, "REVEALED", "Genesis presentation completed", actor);
    if (lifecycle.state === "REVEALED") transition(lifecycle, "COMPLETE", "Genesis lifecycle complete", actor);
    recordGenesisEvent({ agentId, type: "reveal.acknowledged", detail: "Post-mint genesis presentation acknowledged", actor });
    persist();
  }
  return { ok: true, lifecycle, record };
}

/**
 * Server-verified presentation events for an agent. The frontend may only
 * request introductions that appear in this list — animations are triggered
 * by verified records, never by client-side booleans.
 */
export function eligibleIntroEvents(agent: Agent): IntroEvent[] {
  const events: IntroEvent[] = [];
  if (isRevealUnlocked(agent)) events.push("genesis");
  const matches = (db.arenaMatches ?? []).filter((m) => m.agentAId === agent.id || m.agentBId === agent.id);
  const verified = matches.filter((m) => m.verified === true && m.engine === "runtime");
  if (verified.length > 0) events.push("arena_entrance");
  const won = verified.some((m) => (m.winner === "a" && m.agentAId === agent.id) || (m.winner === "b" && m.agentBId === agent.id));
  if (won) events.push("victory");
  const versions = (db.versions ?? []).filter((v) => v.agentId === agent.id);
  if (versions.length > 1 || (agent.version && agent.version !== "1.0.0")) events.push("evolution");
  if ((db.deployments ?? []).some((d) => d.agentId === agent.id && d.status === "live")) events.push("metaverse_arrival");
  return events;
}

/** Whether the verified reveal presentation is unlocked for this agent. */
export function isRevealUnlocked(agent: Agent): boolean {
  const record = getGenesisRecord(agent.id);
  if (record) return record.status === "verified" && record.confirmationState === "confirmed";
  // Legacy fixture agents minted before the policy existed.
  return agent.status !== "draft";
}

/* ─────────────────────────── collections & templates ─────────────────────────── */

export function createGenesisCollection(input: {
  actor: string;
  name?: unknown;
  description?: unknown;
  creatorId?: unknown;
  supplyCap?: unknown;
  tiers?: unknown;
  status?: unknown;
}): GenesisCollection {
  const name = clean(input.name, 80);
  if (name.length < 2) throw new GenesisError(400, "Invalid collection name", "Name must be 2–80 characters");
  const supplyCap = Number(input.supplyCap ?? 0);
  if (!Number.isInteger(supplyCap) || supplyCap < 0 || supplyCap > 10_000_000) throw new GenesisError(400, "Invalid supply cap", "supplyCap must be an integer >= 0");
  let tiers: TierPolicy[];
  if (Array.isArray(input.tiers) && input.tiers.length) {
    const seen = new Set<string>();
    tiers = input.tiers.map((raw) => {
      if (!raw || typeof raw !== "object") throw new GenesisError(400, "Invalid tier policy", "Each tier must be an object");
      const t = raw as Record<string, unknown>;
      const tier = String(t.tier ?? "").toLowerCase() as GenesisTierId;
      if (!(tier in TIER_BY_ID) || seen.has(tier)) throw new GenesisError(400, "Invalid tier policy", "Tiers must be unique valid tier ids");
      seen.add(tier);
      const maxSupply = Number(t.maxSupply ?? 0);
      if (!Number.isInteger(maxSupply) || maxSupply < 0) throw new GenesisError(400, "Invalid tier supply", "Tier maxSupply must be a non-negative integer");
      return {
        tier,
        maxSupply,
        eligibleSources: ["official_collection"],
        visualProfileId: `vfx.${tier}`,
        rarityBasis: tier === "transcendent" ? "curated_one_of_one" : "collection_edition",
      };
    });
  } else {
    tiers = officialCollectionPolicies();
  }
  const status = input.status === "published" ? "published" : "draft";
  const id = `gc-${crypto.randomBytes(5).toString("hex")}`;
  const col: GenesisCollection = {
    id,
    name,
    description: clean(input.description, 600),
    creatorId: clean(input.creatorId, 64) || "cr-platform",
    createdBy: input.actor,
    status,
    supplyCap,
    tiers,
    createdAt: now(),
    updatedAt: now(),
  };
  db.genesisCollections ??= [];
  db.genesisCollections.unshift(col);
  recordGenesisEvent({ agentId: "collection", type: "collection.created", detail: `Genesis collection “${name}” created (${status})`, actor: input.actor, data: { collectionId: id } });
  addAudit({ actor: input.actor, action: "Genesis collection created", target: `${name} (${id})`, category: "contracts", severity: "info" });
  persist();
  return col;
}

export function updateGenesisCollection(id: string, patch: { status?: unknown; name?: unknown; description?: unknown; supplyCap?: unknown }, actor: string): GenesisCollection {
  const col = getCollection(id);
  if (!col) throw new GenesisError(404, "Collection not found", "No genesis collection with that id");
  if (patch.status !== undefined) {
    if (!["draft", "published", "paused"].includes(String(patch.status))) throw new GenesisError(400, "Invalid status", "status must be draft, published or paused");
    col.status = patch.status as GenesisCollection["status"];
  }
  if (patch.name !== undefined) {
    const name = clean(patch.name, 80);
    if (name.length < 2) throw new GenesisError(400, "Invalid collection name", "Name must be 2–80 characters");
    col.name = name;
  }
  if (patch.description !== undefined) col.description = clean(patch.description, 600);
  if (patch.supplyCap !== undefined) {
    const cap = Number(patch.supplyCap);
    if (!Number.isInteger(cap) || cap < 0) throw new GenesisError(400, "Invalid supply cap", "supplyCap must be a non-negative integer");
    col.supplyCap = cap;
  }
  col.updatedAt = now();
  recordGenesisEvent({ agentId: "collection", type: "collection.updated", detail: `Genesis collection “${col.name}” updated to ${col.status}`, actor, data: { collectionId: id } });
  addAudit({ actor, action: "Genesis collection updated", target: `${col.name} (${id}) → ${col.status}`, category: "contracts", severity: "info" });
  persist();
  return col;
}

export function createGenesisTemplate(input: { actor: string; name?: unknown; description?: unknown; creatorId?: unknown; capabilities?: unknown; allowedCustomizations?: unknown; license?: unknown; sourceAgentId?: unknown }, allowedCapabilities: readonly string[]): GenesisTemplate {
  const name = clean(input.name, 80);
  if (name.length < 2) throw new GenesisError(400, "Invalid template name", "Name must be 2–80 characters");
  const capabilities = Array.isArray(input.capabilities)
    ? input.capabilities.filter((c): c is string => typeof c === "string" && allowedCapabilities.includes(c))
    : [];
  if (!capabilities.length) throw new GenesisError(400, "Template needs capabilities", "Declare at least one valid capability");
  const allowedCustomizations = Array.isArray(input.allowedCustomizations)
    ? input.allowedCustomizations.filter((c): c is string => typeof c === "string").map((c) => clean(c, 40)).filter(Boolean).slice(0, 20)
    : ["name", "description", "appearance"];
  const tpl: GenesisTemplate = {
    id: `gt-${crypto.randomBytes(5).toString("hex")}`,
    name,
    description: clean(input.description, 500),
    creatorId: clean(input.creatorId, 64) || "cr-platform",
    createdBy: input.actor,
    capabilities,
    allowedCustomizations,
    license: clean(input.license, 300) || "Template license: attribution required; derivative agents must retain declared capabilities.",
    active: true,
    sourceAgentId: clean(input.sourceAgentId, 64) || undefined,
    createdAt: now(),
  };
  db.genesisTemplates ??= [];
  db.genesisTemplates.unshift(tpl);
  recordGenesisEvent({ agentId: "template", type: "template.created", detail: `Genesis template “${name}” created`, actor: input.actor, data: { templateId: tpl.id } });
  persist();
  return tpl;
}

/** Summary for /api/genesis: authoritative tiers, supply and origins, with legacy fallback clearly labelled. */
export function genesisOverviewAgents(): (Agent & { genesisTier: string; genesisOriginLabel: string; genesisLegacy: boolean; genesisEdition: number | null })[] {
  return db.agents.map((a) => {
    const g = resolveGenesis(a);
    return {
      ...a,
      genesisTier: g.tier.id,
      genesisSource: g.source ?? undefined,
      genesisOrigin: g.originLabel,
      genesisOriginLabel: g.originLabel,
      genesisLegacy: g.legacy,
      genesisEdition: g.record?.editionNumber ?? null,
    };
  });
}

/* ─────────────────────────── provenance gaps & owner attestations ─────────────────────────── */

export function getGenesisCompletions(agentId: string): GenesisCompletion[] {
  return (db.genesisCompletions ?? []).filter((c) => c.agentId === agentId).sort((a, b) => b.at.localeCompare(a.at));
}

function latestCompletion(agentId: string, field: ProvenanceCompletionField): GenesisCompletion | undefined {
  return getGenesisCompletions(agentId).find((c) => c.field === field);
}

/**
 * What a Passport must flag rather than hide. Owner attestations clear the
 * matching gap without rewriting the sealed genesis record.
 */
export function provenanceGaps(agent: Agent): ProvenanceGap[] {
  const gaps: ProvenanceGap[] = [];
  const record = getGenesisRecord(agent.id);
  if (!record) {
    // Legacy records have no sealed origin record to inspect; only token sanity applies.
    if (agent.status !== "draft" && !agent.tokenId) gaps.push({ field: "tokenId", label: "Minted record has no token ID", detail: "The agent is marked minted but no token ID is recorded." });
    return gaps;
  }
  const parentCompletion = latestCompletion(agent.id, "parentTemplateId");
  const importCompletion = latestCompletion(agent.id, "importedFrom");
  const contributorCompletion = latestCompletion(agent.id, "contributors");
  const parent = record.templateId ?? record.parentAgentId ?? (typeof parentCompletion?.value === "string" && parentCompletion.value.trim() ? parentCompletion.value.trim() : null);
  const imported = record.importFramework ?? (typeof importCompletion?.value === "string" && importCompletion.value.trim() ? importCompletion.value.trim() : null);
  const contributors = record.contributors && record.contributors.length > 0 ? record.contributors : Array.isArray(contributorCompletion?.value) ? (contributorCompletion.value as GenesisContributor[]) : null;

  if (record.source === "template" && !parent) {
    gaps.push({ field: "parentTemplateId", label: "Parent template not recorded", detail: "This derivative does not identify the template or minted parent agent it was derived from." });
  }
  if (record.source === "import" && !imported) {
    gaps.push({ field: "importedFrom", label: "External runtime/framework of origin not recorded", detail: "An imported agent must identify the external framework or runtime it came from." });
  }
  if (record.source === "collaborative") {
    if (!contributors || contributors.length === 0) {
      gaps.push({ field: "contributors", label: "No contributor shares recorded", detail: "Collaborative genesis requires contributor attribution and royalty shares." });
    } else {
      const shareError = validateContributorShares(contributors);
      if (shareError) gaps.push({ field: "contributors", label: "Contributor royalty shares invalid", detail: shareError });
    }
  }
  if (agent.status !== "draft" && !agent.tokenId) {
    gaps.push({ field: "tokenId", label: "Minted record has no token ID", detail: "The agent is marked minted but no token ID is recorded." });
  }
  return gaps;
}

const COMPLETION_FIELD_SOURCE: Record<ProvenanceCompletionField, GenesisSource> = {
  parentTemplateId: "template",
  importedFrom: "import",
  contributors: "collaborative",
};

/**
 * Owner-only append-only attestation for a provenance gap. The sealed genesis
 * record is never rewritten; already-recorded or completed fields return 409.
 * Field-to-origin pairing is enforced.
 */
export function completeProvenance(input: {
  agentId: string;
  actor: string;
  field: unknown;
  value: unknown;
}): { completion: GenesisCompletion; gaps: ProvenanceGap[] } {
  const agent = db.agents.find((a) => a.id === input.agentId);
  if (!agent) throw new GenesisError(404, "Agent not found", "No agent exists with this id");
  if (agent.owner.toLowerCase() !== input.actor.toLowerCase()) {
    throw new GenesisError(403, "Not the owner", "Only the current owner may attest provenance for this agent");
  }
  const record = getGenesisRecord(agent.id);
  if (!record) throw new GenesisError(409, "No genesis record", "This agent has no genesis record to complete");
  const field = String(input.field ?? "") as ProvenanceCompletionField;
  if (!(field in COMPLETION_FIELD_SOURCE)) throw new GenesisError(400, "Invalid provenance field", "field must be parentTemplateId, importedFrom or contributors");
  if (record.source !== COMPLETION_FIELD_SOURCE[field]) {
    throw new GenesisError(409, "Field does not apply", `The ${field} attestation applies only to ${COMPLETION_FIELD_SOURCE[field]} genesis`);
  }
  if (field === "parentTemplateId") {
    if (record.templateId || record.parentAgentId) throw new GenesisError(409, "Already recorded", "The sealed genesis record already names a parent template or parent agent");
    if (latestCompletion(agent.id, field)) throw new GenesisError(409, "Already attested", "A parent template attestation is already recorded");
  }
  if (field === "importedFrom") {
    if (record.importFramework) throw new GenesisError(409, "Already recorded", "The sealed genesis record already names the import framework");
    if (latestCompletion(agent.id, field)) throw new GenesisError(409, "Already attested", "An import origin attestation is already recorded");
  }
  if (field === "contributors") {
    if (record.contributors && record.contributors.length > 0) throw new GenesisError(409, "Already recorded", "The sealed genesis record already lists contributors");
    if (latestCompletion(agent.id, field)) throw new GenesisError(409, "Already attested", "A contributor attestation is already recorded");
  }

  let value: string | GenesisContributor[];
  if (field === "contributors") {
    if (!Array.isArray(input.value)) throw new GenesisError(400, "Invalid contributors", "value must be an array of contributors with address, basis-point share and role");
    if (input.value.length > 8) throw new GenesisError(400, "Too many contributors", "At most 8 contributors are supported");
    const rows: GenesisContributor[] = [];
    for (const raw of input.value) {
      if (!raw || typeof raw !== "object") throw new GenesisError(400, "Invalid contributor", "Each contributor must be an object");
      const c = raw as Record<string, unknown>;
      if (!isAddress(c.address)) throw new GenesisError(400, "Invalid contributor address", "Each contributor address must be a 20-byte hex address");
      const bps = Number(c.bps);
      if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) throw new GenesisError(400, "Invalid contributor share", "Contributor shares must be whole basis points between 0 and 10000");
      rows.push({ address: c.address.toLowerCase(), bps, role: clean(c.role, 40) || "contributor" });
    }
    const shareError = validateContributorShares(rows);
    if (shareError) throw new GenesisError(400, "Invalid contributor shares", shareError);
    value = rows;
  } else {
    const text = clean(input.value, 160);
    if (!text) throw new GenesisError(400, "Value required", `Provide the missing ${field === "parentTemplateId" ? "parent template or parent agent id" : "external framework/runtime of origin"}`);
    if (field === "parentTemplateId" && /\s/.test(text)) throw new GenesisError(400, "Invalid parent reference", "Use the template or agent id without whitespace");
    value = text;
  }

  const completion: GenesisCompletion = {
    id: `gcp-${crypto.randomBytes(5).toString("hex")}`,
    agentId: agent.id,
    field,
    value,
    attestedBy: input.actor.toLowerCase(),
    at: now(),
  };
  db.genesisCompletions ??= [];
  db.genesisCompletions.unshift(completion);
  recordGenesisEvent({
    agentId: agent.id,
    type: "provenance.attested",
    detail: `Owner attestation appended for ${field} (sealed genesis record unchanged)`,
    actor: input.actor,
    data: { completionId: completion.id, field },
  });
  addAudit({ actor: input.actor, action: "Provenance gap attested", target: `${agent.name} - ${field}`, category: "contracts", severity: "info" });
  persist();
  return { completion, gaps: provenanceGaps(agent) };
}

export function tierDistribution() {
  const nonDraft = db.agents.filter((a) => a.status !== "draft");
  return GENESIS_TIERS.map((t) => {
    let count = 0;
    for (const a of nonDraft) if (resolveGenesis(a).tier.id === t.id) count++;
    return { id: t.id, name: t.name, rarity: t.rarityLabel, count, maxSupply: t.maxSupply, color: t.color };
  });
}
