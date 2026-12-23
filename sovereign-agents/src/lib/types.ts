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
