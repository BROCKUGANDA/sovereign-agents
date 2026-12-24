export type FormType = "sentinel" | "oracle" | "nomad" | "warden";
export type AgentStatus = "draft" | "minted" | "deployed";
export type Rarity = "standard" | "rare" | "epic" | "mythic";
export type RuntimeStatus = "online" | "idle" | "offline" | "unbound";

export interface AgentForm {
  type: FormType;
  primary: string;
  secondary: string;
  glow: number; // 0..1
  speed: number; // 0..1
  armor: number; // 0..1
}

export interface ProvenanceEvent {
  id: string;
  type: string; // created | minted | transferred | listed | sold | deployed | licensed | updated | offer
  title: string;
  detail?: string;
  actor?: string;
  txHash?: string;
  at: string;
}

export interface AgentOperator {
  address: string;
  role: string;
  scopes: string[];
  budgetCallsPerDay: number;
  status: "active" | "paused";
  grantedAt: string;
}

export interface AgentExecutionPolicy {
  confirmTransfers: boolean;
  allowExternalApis: boolean;
  rateLimit: number;
  sessionTtl: string;
}

export interface AgentPermissions {
  operators: AgentOperator[];
  policy: AgentExecutionPolicy;
}

export interface Agent {
  id: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  creatorId: string;
  form: AgentForm;
  capabilities: string[];
  traits: { label: string; value: number }[];
  stats: {
    autonomy: number;
    reasoning: number;
    creativity: number;
    interaction: number;
    reliability: number;
  };
  languages: string[];
  availability: string;
  runtime: {
    provider: string;
    model: string;
    status: RuntimeStatus;
    endpoint?: string;
  };
  status: AgentStatus;
  chainId?: number;
  contract?: string;
  tokenId?: string;
  mintedAt?: string;
  royaltyBps: number;
  owner: string;
  collectionId?: string;
  lastSaleEth?: number;
  licenseTerms: {
    personal: boolean;
    commercial: boolean;
    derivative: boolean;
    exclusive: boolean;
  };
  version: string;
  views: number;
  favorites: number;
  provenance: ProvenanceEvent[];
  createdAt: string;
  rarity: Rarity;
  /** Genesis tier (initiate | ascendant | elite | sovereign | transcendent) — defaults from rarity. */
  genesisTier?: string;
  /** Genesis source assigned by the server-side genesis policy (never client-selectable). */
  genesisSource?: GenesisSource;
  /** Human-readable origin recorded at mint ("Creator Genesis", "Official Genesis Collection", ...). */
  genesisOrigin?: string;
}

export interface Creator {
  id: string;
  name: string;
  handle: string;
  address: string;
  bio: string;
  verified: boolean;
  hue: number;
  followers: number;
  joinedAt: string;
}

export interface Collection {
  id: string;
  name: string;
  description: string;
  creatorId: string;
  verified: boolean;
  bannerForm: AgentForm;
  agentIds: string[];
  floorEth: number;
  volumeEth: number;
  createdAt: string;
}

export interface Offer {
  id: string;
  listingId: string;
  from: string;
  amountEth: number;
  expiresAt: string;
  status: "active" | "accepted" | "declined" | "cancelled";
  createdAt: string;
  message?: string;
}

export interface Listing {
  id: string;
  agentId: string;
  seller: string;
  type: "fixed" | "auction";
  priceEth: number;
  endsAt?: string;
  topOfferEth?: number;
  offers: Offer[];
  status: "active" | "sold" | "cancelled" | "expired";
  createdAt: string;
  txHash?: string;
  /** EIP-712 sell order signed by the seller for the on-chain marketplace. */
  order?: SignedListingOrder;
  /** On-chain AgentAuction auction id (auctions only — set after AuctionCreated is verified). */
  auctionId?: string;
}

export interface SignedListingOrder {
  seller: string;
  tokenId: string;
  paymentToken: string;
  price: string;
  nonce: string;
  deadline: string;
  signature: string;
}

/** An item inside a multi-agent bundle. Each item carries its own signed sell order. */
export interface BundleItem {
  agentId: string;
  priceEth: number;
  order?: SignedListingOrder;
}

/** A grouped sale of two or more agents owned by one seller. */
export interface AgentBundle {
  id: string;
  seller: string;
  name: string;
  description?: string;
  items: BundleItem[];
  /** Sum of the item prices (ETH). Each item settles through its own signed order. */
  priceEth: number;
  status: "active" | "sold" | "cancelled";
  createdAt: string;
  buyer?: string;
  soldAt?: string;
  txHash?: string;
  txHashes?: string[];
}

export type LicenseType =
  | "personal"
  | "commercial"
  | "game"
  | "metaverse"
  | "media"
  | "developer"
  | "exclusive";

export interface License {
  id: string;
  agentId: string;
  licensee: string;
  type: LicenseType;
  scope: string;
  issuedAt: string;
  expiresAt?: string;
  status: "active" | "expired" | "revoked";
  revenueEth?: number;
}

export interface Platform {
  id: string;
  name: string;
  status: "connected" | "available" | "coming";
  description: string;
  formats: string[];
  chains: number[];
  latencyMs: number;
  deployments: number;
  hue: number;
  /** Upstream API base the adapter talks to (real endpoint or "not configured"). */
  endpoint?: string;
  /** Env var an operator sets to configure this destination. */
  configEnv?: string;
  /** True when the adapter's upstream deployment API is configured. */
  configured?: boolean;
  /** True when deployAgent can publish to the upstream platform. */
  deploySupported?: boolean;
  /** Short honest note about the adapter's capabilities/limits. */
  adapterNote?: string;
  /** Latest live HTTP probe of the platform's API (populated by the adapters route/pages). */
  live?: {
    authenticated: boolean;
    detail: string | null;
    latencyMs: number;
    checkedAt: string;
  };
}

export interface Deployment {
  id: string;
  agentId: string;
  platformId: string;
  owner: string;
  status:
    | "queued"
    | "validating"
    | "processing"
    | "deploying"
    | "live"
    | "error"
    | "paused"
    | "retired";
  region: string;
  land?: string;
  deployedAt?: string;
  /** Destination URL returned by the platform adapter (when deployed for real). */
  destinationUrl?: string;
  /** Deployment identifier returned by the platform adapter. */
  remoteDeploymentId?: string;
  syncStatus: "synced" | "syncing" | "drifted";
  lastSyncAt: string;
  checks: { name: string; state: "pass" | "warn" | "fail" }[];
}

export interface ActivityEvent {
  id: string;
  type:
    | "mint"
    | "sale"
    | "list"
    | "offer"
    | "transfer"
    | "deploy"
    | "license"
    | "follow"
    | "update";
  actor: string;
  agentId?: string;
  amountEth?: number;
  txHash?: string;
  at: string;
  detail?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  at: string;
  read: boolean;
  kind: "sale" | "offer" | "deploy" | "system" | "license" | "mint";
}

export interface TxRecord {
  hash: string;
  kind: string; // mint | list | buy | cancel | accept-offer | deploy | transfer | approve
  title: string;
  from: string;
  to?: string;
  valueEth: number;
  chainId: number;
  status: "pending" | "confirming" | "confirmed" | "failed";
  createdAt: number;
  blockNumber?: number;
  gasGwei?: number;
  data?: Record<string, unknown>;
  summary?: { label: string; value: string }[];
}

export interface WalletSession {
  address: string;
  chainId: number;
  connectedAt: string;
  provider: string;
}

export interface StoredSession extends WalletSession {
  id: string;
  simulated: boolean;
  expiresAt: number;
  balanceEth: number;
}

export type AuditCategory = "security" | "contracts" | "marketplace" | "users" | "system";
export type AuditSeverity = "info" | "warn" | "critical";

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  category: AuditCategory;
  severity: AuditSeverity;
  at: string;
}

/* ── v2 platform entities ─────────────────────────────────── */

export interface Review {
  id: string;
  agentId: string;
  author: string;
  rating: number; // 1..5
  title: string;
  body: string;
  helpful: number;
  verified: boolean; // verified license holder
  createdAt: string;
}

export interface Question {
  id: string;
  agentId: string;
  author: string;
  body: string;
  answer?: string;
  answeredBy?: string;
  createdAt: string;
  answeredAt?: string;
}

export interface VersionEntry {
  id: string;
  agentId: string;
  version: string;
  notes: string;
  at: string;
}

export interface PricePoint {
  t: number; // epoch ms
  priceEth: number;
}

export interface ApiKey {
  id: string;
  label: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  lastUsedAt?: string;
  revoked: boolean;
}

export interface FeatureFlag {
  key: string;
  label: string;
  description: string;
  enabled: boolean;
  rollout: number; // 0..100
}

export interface ModerationItem {
  id: string;
  kind: "agent" | "listing" | "review";
  refId: string;
  refLabel: string;
  reason: string;
  detail: string;
  status: "pending" | "approved" | "rejected";
  reportedAt: string;
  reporter: string;
}

/* ── Arena, user profiles and runtime vault ─────────────── */

export type EquipmentSlot = "core" | "halo" | "trail" | "sigil";

export interface EquipmentItem {
  id: string;
  name: string;
  slot: EquipmentSlot;
  supply: number;
  compatible: FormType[] | "all";
  color: string;
  note: string;
  /** ERC-1155 edition id when minted on-chain. */
  editionId?: string;
  owner?: string;
  createdAt?: string;
}

/** A fixed-price listing for an ERC-1155 equipment edition (platform ledger settlement). */
export interface EquipmentListing {
  id: string;
  itemId: string;
  seller: string;
  priceEth: number;
  quantity: number;
  status: "active" | "sold" | "cancelled";
  createdAt: string;
  buyer?: string;
  soldAt?: string;
}

export interface ArenaMatchRecord {
  id: string;
  world: string;
  challengeId: string;
  mode: "duel" | "practice" | "tournament";
  seed: string;
  agentAId: string;
  agentBId: string | null;
  agentAName: string;
  agentBName: string;
  scores: { a: number; b: number };
  metrics: { a: Record<string, number>; b: Record<string, number> };
  winner: "a" | "b" | "draw";
  steps: number;
  summary: string;
  events: { step: number; actor: string; kind: string; detail: string; state: Record<string, number | string> }[];
  ratingBefore: { a: number; b: number };
  ratingAfter: { a: number; b: number };
  status: "completed" | "failed";
  createdAt: string;
  actor: string;
  /** Execution engine that produced this match. */
  engine?: "simulation" | "runtime";
  /** Only independently evaluated runtime matches are verified. Simulated matches are exhibition only. */
  verified?: boolean;
  label?: string;
  evidenceCid?: string;
  evaluatorId?: string;
  evaluatorPublicKey?: string;
  evaluatorSignature?: string;
  environmentVersion?: string;
  challengeVersion?: string;
  runtimeFingerprints?: { a?: string | null; b?: string | null };
  toolCalls?: { a: number; b: number };
}

export interface ArenaRatingEntry {
  rating: number;
  matches: number;
  wins: number;
  losses: number;
  draws: number;
  scoreSum: number;
}

export interface ArenaRatingRecord {
  agentId: string;
  /** Ratings from verified runtime matches only. */
  byWorld: Record<string, ArenaRatingEntry>;
  /** Separate Ratings from simulation ("Exhibition") matches — never mixed with verified ratings. */
  exhibitionByWorld?: Record<string, ArenaRatingEntry>;
}

export interface ArenaCredential {
  id: string;
  agentId: string;
  agentName: string;
  world: string;
  challengeId: string;
  matchId: string;
  score: number;
  rank: string;
  agentVersion: string;
  tokenId?: string;
  chainId?: number;
  issuedAt: string;
  integrityHash: string;
  /** Verified credentials require a real runtime, an independent evaluator and stored evidence. */
  verified?: boolean;
  kind?: "exhibition" | "verified";
  capabilityId?: string;
  runtimeFingerprint?: string;
  environmentVersion?: string;
  challengeVersion?: string;
  evidenceCid?: string;
  evaluatorId?: string;
  evaluatorPublicKey?: string;
  signature?: string;
  verifiedAt?: string;
}

export interface ArenaTournamentRecord {
  id: string;
  name: string;
  world: string;
  status: "completed" | "active";
  entries: string[];
  rounds: { round: number; matches: { agentAId: string; agentBId: string; matchId: string; winnerId: string | null; scoreA: number; scoreB: number }[] }[];
  winnerId: string | null;
  createdAt: string;
  actor: string;
}

export interface UserProfile {
  address: string;
  displayName: string;
  bio: string;
  email?: string;
  preferences?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface RuntimeVaultEntry {
  agentId: string;
  provider: string;
  /** AES-256-GCM encrypted credential (never returned in plaintext). */
  ciphertext: string;
  iv: string;
  tag: string;
  updatedAt: string;
  lastTest?: { ok: boolean; latencyMs: number | null; status: number | null; detail: string; at: string };
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  kind: "info" | "success" | "warning";
  at: string;
  active: boolean;
  cta?: { label: string; href: string };
}

export interface PromptTemplate {
  id: string;
  name: string;
  category: string;
  body: string;
  uses: number;
}

export type GenesisSource = "creator" | "official_collection" | "template" | "import" | "collaborative";
export type GenesisTierId = "initiate" | "ascendant" | "elite" | "sovereign" | "transcendent";
export type GenesisConfirmationState = "unconfirmed" | "pending" | "confirmed" | "reorged";
export type MintLifecycleState =
  | "DRAFT"
  | "PREPARING"
  | "VALIDATING"
  | "AWAITING_SIGNATURE"
  | "SUBMITTED"
  | "PENDING"
  | "CONFIRMED"
  | "METADATA_VERIFIED"
  | "GENESIS_PENDING"
  | "REVEALED"
  | "COMPLETE"
  | "FAILED"
  | "RECOVERING";

export interface GenesisContributor {
  address: string;
  bps: number;
  role: string;
}

export interface LegacyChainDeployment {
  identity: string;
  assets: string;
  marketplace: string;
  auction: string;
  license: string;
  delegation: string;
  fees: string;
  deployedAt: string;
  identityVersion: 1;
  replacedAt: string;
  replacedBy: string;
}

/**
 * A legacy V1 identity token that is being replaced by a V2 token for the same
 * agent. The old contract stays untouched; the claim mints the replacement to
 * the current owner and updates the agent's active contract/token reference.
 */
export interface MigrationClaim {
  id: string;
  agentId: string;
  agentName: string;
  chainId: number;
  legacyContract: string;
  legacyTokenId: string;
  newContract: string;
  owner: string;
  status: "pending" | "claimed" | "cancelled";
  voucher: MintVoucher | null;
  voucherSignature: string | null;
  txHash: string | null;
  newTokenId: string | null;
  createdAt: string;
  updatedAt: string;
  claimedAt?: string;
}

export interface GenesisTierPolicy {
  tier: GenesisTierId;
  maxSupply: number;
  /** eligible source required for this tier, e.g. ["creator"] or ["official_collection","collaborative"] */
  eligibleSources: GenesisSource[];
  visualProfileId: string;
  rarityBasis: string;
}

export interface GenesisCollection {
  id: string;
  name: string;
  description: string;
  creatorId: string;
  createdBy: string;
  status: "draft" | "published" | "paused";
  /** Total supply across all tiers; 0 = open (tier caps still apply). */
  supplyCap: number;
  tiers: GenesisTierPolicy[];
  createdAt: string;
  updatedAt: string;
}

export interface GenesisTemplate {
  id: string;
  name: string;
  description: string;
  creatorId: string;
  createdBy: string;
  capabilities: string[];
  allowedCustomizations: string[];
  license: string;
  active: boolean;
  /** Optional existing agent this blueprint was derived from (parent provenance). */
  sourceAgentId?: string;
  createdAt: string;
}

export interface GenesisRecord {
  id: string;
  agentId: string;
  source: GenesisSource;
  collectionId: string | null;
  templateId: string | null;
  parentAgentId: string | null;
  contributors: GenesisContributor[];
  tier: GenesisTierId;
  editionNumber: number;
  supplyCap: number;
  rarityBasis: string;
  policyVersion: string;
  visualProfileId: string;
  /** Origin metadata captured at prepare time for import genesis records. */
  importFramework?: string | null;
  importSourceUrl?: string | null;
  chainId: number | null;
  contractAddress: string | null;
  tokenId: string | null;
  mintTxHash: string | null;
  metadataCid: string | null;
  metadataURI: string | null;
  confirmationState: GenesisConfirmationState;
  status: "prepared" | "minted" | "verified" | "failed";
  createdAt: string;
  verifiedAt?: string;
  revealAcknowledgedAt?: string;
  /** Explicitly records whether the tier was derived from a legacy record rather than a policy decision. */
  legacy?: boolean;
}

export type ProvenanceCompletionField = "parentTemplateId" | "importedFrom" | "contributors";

/**
 * Append-only owner attestation that fills a missing provenance gap without
 * rewriting the sealed GenesisRecord.
 */
export interface GenesisCompletion {
  id: string;
  agentId: string;
  field: ProvenanceCompletionField;
  value: string | GenesisContributor[] | null;
  attestedBy: string;
  at: string;
  note?: string;
}

export interface ProvenanceGap {
  field: ProvenanceCompletionField | "tokenId";
  label: string;
  detail: string;
}

export interface GenesisEvent {
  id: string;
  agentId: string;
  type:
    | "genesis.prepared"
    | "genesis.validated"
    | "genesis.failed"
    | "mint.submitted"
    | "mint.confirmed"
    | "metadata.verified"
    | "mint.failed"
    | "mint.recovered"
    | "reveal.acknowledged"
    | "collection.created"
    | "collection.updated"
    | "template.created"
    | "source.imported"
    | "source.collaborative"
    | "provenance.attested";
  detail: string;
  actor?: string;
  data?: Record<string, unknown>;
  at: string;
}

export interface MintVoucher {
  recipient: string;
  agentIdHash: string;
  collectionIdHash: string;
  tier: number;
  edition: number;
  supplyCap: number;
  collectionSupplyCap: number;
  deadline: string;
  nonce: string;
  chainId: number;
  verifyingContract: string;
}

export interface MintLifecycleEvent {
  state: MintLifecycleState;
  detail: string;
  at: string;
  actor?: string;
}

export interface MintLifecycle {
  id: string;
  agentId: string;
  attempt: number;
  idempotencyKey: string;
  state: MintLifecycleState;
  source: GenesisSource;
  collectionId: string | null;
  tier: GenesisTierId;
  editionNumber: number;
  supplyCap: number;
  policyVersion: string;
  recipient: string;
  voucher: MintVoucher | null;
  voucherSignature: string | null;
  txHash: string | null;
  confirmations: number;
  blockNumber: number | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  history: MintLifecycleEvent[];
  /** True once a valid on-chain mint has been observed — a second mint is never allowed. */
  consumed: boolean;
  legacy?: boolean;
}

export type RuntimeAdapterKind = "openai_compatible" | "http_agent";

export interface RuntimeConnection {
  agentId: string;
  adapter: RuntimeAdapterKind;
  endpoint: string;
  model: string;
  /** Private system prompt; kept server-side and never placed in NFT metadata. */
  systemPrompt?: string;
  /** Capability ids this runtime is configured to execute. */
  capabilities: string[];
  /** Tools the runtime is allowed to invoke. */
  allowedTools: string[];
  maxTokens: number;
  maxToolCalls: number;
  maxExecutionTimeMs: number;
  updatedAt: string;
  updatedBy: string;
  /** Deterministic fingerprint over adapter/endpoint/model/system prompt/capabilities; changes invalidate verified badges. */
  fingerprint: string;
}

export interface RuntimeGrant {
  agentId: string;
  address: string;
  role: "owner" | "operator";
  capabilities: string[];
  tools: string[];
  status: "active" | "revoked";
  grantedBy: string;
  grantedAt: string;
  revokedAt?: string;
  expiresAt?: string;
}

export interface VerifiedEvidenceRecord {
  id: string;
  kind: "intelligence_challenge" | "strategy_duel";
  challengeId: string;
  challengeVersion: string;
  environmentVersion: string;
  agentId: string;
  agentVersion: string;
  runtimeFingerprint: string;
  evidenceCid: string | null;
  evidenceHash: string;
  evaluatorId: string;
  evaluatorPublicKey: string;
  signature: string;
  issuedAt: string;
}

export interface ExecutionEvent {
  step: number;
  actor: string;
  kind: string;
  detail: string;
  state: Record<string, number | string>;
}

export interface VerificationResult {
  verified: boolean;
  reason?: string;
}

export type { AgentPermissions as AgentPermissionsShape };

export interface Db {
  version: number;
  agents: Agent[];
  creators: Creator[];
  collections: Collection[];
  listings: Listing[];
  licenses: License[];
  platforms: Platform[];
  deployments: Deployment[];
  activity: ActivityEvent[];
  notifications: AppNotification[];
  txs: TxRecord[];
  wallet: WalletSession | null;
  demoBalanceEth: number;
}
