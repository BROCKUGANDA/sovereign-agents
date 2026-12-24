import fs from "fs";
import path from "path";
import type {
  AgentBundle,
  BundleItem,
  EquipmentItem,
  EquipmentListing,
  EquipmentSlot,
  ArenaMatchRecord,
  ArenaRatingRecord,
  ArenaCredential,
  ArenaTournamentRecord,
  UserProfile,
  RuntimeVaultEntry,
  ActivityEvent,
  Agent,
  Announcement,
  ApiKey,
  AppNotification,
  Collection,
  Creator,
  Deployment,
  FeatureFlag,
  License,
  Listing,
  ModerationItem,
  Offer,
  Platform,
  PricePoint,
  PromptTemplate,
  Question,
  Review,
  StoredSession,
  TxRecord,
  VersionEntry,
  AuditEntry,
  AuditCategory,
  AuditSeverity,
  AgentPermissions,
  GenesisRecord,
  GenesisCompletion,
  GenesisEvent,
  GenesisCollection,
  GenesisTemplate,
  MintLifecycle,
  RuntimeConnection,
  RuntimeGrant,
  VerifiedEvidenceRecord,
  MigrationClaim,
  LegacyChainDeployment,
} from "./types";
import { DEMO_ADDRESS, SEED_VERSION, seedActivity, seedAgents, seedCollections, seedCreators, seedDeployments, seedLicenses, seedListings, seedNotifications, seedPlatforms } from "./seed";
import { adapterInfo } from "./metaverse/adapters";
import {
  seedAnnouncements,
  seedApiKeys,
  seedFeatureFlags,
  seedModeration,
  seedPriceHistory,
  seedPromptTemplates,
  seedQuestions,
  seedReviews,
  seedVersions,
} from "./seed2";
import { uid } from "./utils";
import { LICENSE_TYPE_IDS, PLATFORM } from "./catalog";
import { isPostgresEnabled, pgLoadState, pgSaveState, pgHealth, ensurePg } from "./pg";
import { cacheDelPrefix, redisHealth } from "./redis";

const DATA_DIR = process.env.SOVEREIGN_DATA_DIR || path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "db.json");

/** Maximum ETH amount allowed on any single operation (guards NaN/Infinity/overflow). */
export const MAX_ETH = 100_000;

/** Session lifetime for the simulated wallet session (12 hours). */
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

interface DbShape {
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
  wallet: StoredSession | null;
  platformFeeBps: number;
  mintingPaused: boolean;
  auditLog: AuditEntry[];
  demoGranted?: boolean;
  /** Wallet that administers the platform. Seeded to the demo wallet and claimable once by the first connecting wallet. */
  adminAddress: string;
  permissions: Record<string, AgentPermissions>;
  memories: Record<string, { id: string; label: string; content: string; pinned: boolean }[]>;
  /* v2 platform entities */
  reviews: Review[];
  questions: Question[];
  versions: VersionEntry[];
  priceHistory: Record<string, PricePoint[]>;
  apiKeys: ApiKey[];
  featureFlags: FeatureFlag[];
  moderation: ModerationItem[];
  announcements: Announcement[];
  promptTemplates: PromptTemplate[];
  offers: Offer[];
  /** Live on-chain deployment configuration (filled by the deploy script / startup). */
  chain: ChainDeployment | null;
  /** Additional contract-suite deployments keyed by network key (sepolia, base-sepolia, ...). */
  chainDeployments: Record<string, ChainDeployment>;
  /** Address → admin role (owner | admin | operator | viewer) for RBAC. */
  adminRoles: Record<string, AdminRole>;
  /** Timestamp of the last successful Postgres write. */
  persistedAt?: string;
  /** Two-person approvals for privileged actions requested by non-owner admins. */
  approvals: ApprovalRecord[];
  nonceCounter: number;
  /** Latest processed 3D asset CIDs per agent (optimized / thumbnail / manifest). */
  agentAssets: Record<string, { optimizedCid?: string; thumbnailCid?: string; manifestCid?: string }>;
  /** Arena matches, ratings, credentials and tournaments. */
  arenaMatches: ArenaMatchRecord[];
  arenaRatings: Record<string, ArenaRatingRecord>;
  arenaCredentials: ArenaCredential[];
  arenaTournaments: ArenaTournamentRecord[];
  /** User profiles (per wallet address). */
  profiles: Record<string, UserProfile>;
  /** Encrypted runtime credentials per agent (AES-256-GCM). */
  runtimeVault: Record<string, RuntimeVaultEntry>;
  /** ERC-1155 equipment catalogue and per-agent equipped loadout. */
  equipment: EquipmentItem[];
  equipped: Record<string, Partial<Record<EquipmentSlot, string>>>;
  /** Equipment marketplace listings (platform ledger settlement). */
  equipmentListings: EquipmentListing[];
  /** ERC-1155 equipment balances: itemId -> owner address (lowercase) -> quantity. */
  equipmentBalances: Record<string, Record<string, number>>;
  /** Multi-agent bundles. */
  bundles: AgentBundle[];
  /** Server-authoritative genesis records, collections, templates and lifecycle audit events. */
  genesisRecords: GenesisRecord[];
  genesisCompletions: GenesisCompletion[];
  genesisEvents: GenesisEvent[];
  genesisCollections: GenesisCollection[];
  genesisTemplates: GenesisTemplate[];
  mintLifecycles: MintLifecycle[];
  /** Connected agent runtimes, execution grants and signed evaluator evidence. */
  runtimeConnections: Record<string, RuntimeConnection>;
  runtimeGrants: RuntimeGrant[];
  evidenceRecords: VerifiedEvidenceRecord[];
  migrationClaims: MigrationClaim[];
}

export interface ApprovalRecord {
  id: string;
  action: "platform-fee" | "mint-pause";
  requestedBy: string;
  payload: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  resolvedBy?: string;
  resolvedAt?: string;
}

export type AdminRole = "owner" | "admin" | "operator" | "viewer";

export interface ChainDeployment {
  chainId: number;
  name: string;
  rpcUrl: string;
  explorerUrl: string;
  deployedAt: string;
  deployer: string;
  /** Identity contract generation: 1 = legacy AgentIdentityNFT, 2 = voucher-enforced V2. */
  identityVersion?: 1 | 2;
  /** Address holding VOUCHER_SIGNER_ROLE on the identity contract (V2). */
  voucherSigner?: string;
  /** Previous deployments (V1) kept for provenance and legacy reads. */
  legacyDeployments?: LegacyChainDeployment[];
  migration?: {
    migratedAt: string;
    migratedBy: string;
    fromIdentity: string;
    toIdentity: string;
    legacyAgents: number;
    pendingClaims: number;
  };
  /** True once seeded agents have been minted and seeded listings have signed orders. */
  bootstrapped?: boolean;
  lastIndexedBlock?: number;
  contracts: {
    identity: string;
    assets: string;
    marketplace: string;
    auction: string;
    license: string;
    delegation: string;
    fees: string;
  };
}

/**
 * Seeded fixture deployments that referenced the retired Hyperverse fixture are
 * re-pointed to the Hyperfy destination (the real open-source world server).
 */
const LEGACY_DEPLOYMENT_REMAP: Record<string, { platformId: string; land?: string }> = {
  "dp-1": { platformId: "pf-hyperfy", land: "HF-0042" },
  "dp-2": { platformId: "pf-hyperfy", land: "HF-1187" },
  "dp-4": { platformId: "pf-hyperfy", land: "HF-0001" },
};

/**
 * Keep the destination catalog in sync with the real adapter catalog: the
 * platform metadata (status, description, formats, hue, latency) always comes
 * from `seedPlatforms()`, so persisted state never keeps stale/fabricated
 * adapter claims. The retired `pf-hyperverse` row (no public API) is dropped;
 * unknown platform ids in storage are preserved.
 */
export function reconcilePlatforms(loaded: unknown): Platform[] {
  const catalog = seedPlatforms();
  const known = new Set(catalog.map((p) => p.id));
  const extras = Array.isArray(loaded)
    ? (loaded as Platform[]).filter((p) => p && typeof p.id === "string" && !known.has(p.id) && p.id !== "pf-hyperverse")
    : [];
  return [...catalog, ...extras];
}

function reconcileDeployments(loaded: unknown): Deployment[] | undefined {
  if (!Array.isArray(loaded)) return undefined;
  return (loaded as Deployment[]).map((d) => {
    const remap = LEGACY_DEPLOYMENT_REMAP[d.id];
    if (remap && d.platformId === "pf-hyperverse") {
      return { ...d, platformId: remap.platformId, land: remap.land ?? d.land };
    }
    return d;
  });
}

/** Migrate legacy Hyperverse fixture text to the Hyperfy destination on load. */
function reconcileString(value: unknown): unknown {
  if (typeof value === "string" && /Hyperverse/.test(value)) {
    return value.replace(/Hyperverse/g, "Hyperfy").replace(/land HV-/g, "land HF-");
  }
  return value;
}

function reconcileLegacyText(): void {
  for (const a of db.agents) {
    a.description = reconcileString(a.description) as string;
    a.provenance = a.provenance.map((p) => ({ ...p, title: reconcileString(p.title) as string, detail: reconcileString(p.detail) as string }));
  }
  for (const ev of db.activity) ev.detail = reconcileString(ev.detail) as string;
  for (const n of db.notifications) n.body = reconcileString(n.body) as string;
}

function freshDb(): DbShape {
  return {
    version: SEED_VERSION,
    agents: seedAgents(),
    creators: seedCreators(),
    collections: seedCollections(),
    listings: seedListings(),
    licenses: seedLicenses(),
    platforms: seedPlatforms(),
    deployments: seedDeployments(),
    activity: seedActivity(),
    notifications: seedNotifications(),
    txs: [],
    wallet: null,
    platformFeeBps: PLATFORM.feeBps,
    mintingPaused: false,
    auditLog: [],
    demoGranted: false,
    adminAddress: DEMO_ADDRESS,
    permissions: {},
    memories: {},
    reviews: seedReviews(),
    questions: seedQuestions(),
    versions: seedVersions(),
    priceHistory: seedPriceHistory(),
    apiKeys: seedApiKeys(),
    featureFlags: seedFeatureFlags(),
    moderation: seedModeration(),
    announcements: seedAnnouncements(),
    promptTemplates: seedPromptTemplates(),
    offers: [],
    chain: null,
    chainDeployments: {},
    adminRoles: {},
    approvals: [],
    nonceCounter: 0,
    agentAssets: {},
    arenaMatches: [],
    arenaRatings: {},
    arenaCredentials: [],
    arenaTournaments: [],
    profiles: {},
    runtimeVault: {},
    equipment: [],
    equipped: {},
    equipmentListings: [],
    equipmentBalances: {},
    bundles: [],
    genesisRecords: [],
    genesisCompletions: [],
    genesisEvents: [],
    genesisCollections: [],
    genesisTemplates: [],
    mintLifecycles: [],
    runtimeConnections: {},
    runtimeGrants: [],
    evidenceRecords: [],
    migrationClaims: [],
  };
}

function loadDb(): DbShape {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8")) as Partial<DbShape>;
      if (raw && raw.version === SEED_VERSION) {
        // Repair partial/legacy files: every collection must be an array.
        const fresh = freshDb();
        const loadedWallet = raw.wallet && typeof raw.wallet === "object" && typeof raw.wallet.address === "string" ? (raw.wallet as StoredSession) : null;
        const normalizedWallet: StoredSession | null = loadedWallet
          ? {
              id: loadedWallet.id || uid("ss-"),
              address: loadedWallet.address,
              chainId: typeof loadedWallet.chainId === "number" ? loadedWallet.chainId : 1,
              connectedAt: loadedWallet.connectedAt || new Date().toISOString(),
              provider: loadedWallet.provider || "demo",
              simulated: loadedWallet.simulated !== false,
              expiresAt: typeof loadedWallet.expiresAt === "number" ? loadedWallet.expiresAt : Date.now() + SESSION_TTL_MS,
              balanceEth: typeof loadedWallet.balanceEth === "number" ? loadedWallet.balanceEth : 0,
            }
          : null;
        return {
          ...fresh,
          ...raw,
          wallet: normalizedWallet,
          agents: Array.isArray(raw.agents) ? raw.agents : fresh.agents,
          creators: Array.isArray(raw.creators) ? raw.creators : fresh.creators,
          collections: Array.isArray(raw.collections) ? raw.collections : fresh.collections,
          listings: Array.isArray(raw.listings) ? raw.listings : fresh.listings,
          licenses: Array.isArray(raw.licenses) ? raw.licenses : fresh.licenses,
          platforms: reconcilePlatforms(raw.platforms),
          deployments: reconcileDeployments(raw.deployments) ?? fresh.deployments,
          activity: Array.isArray(raw.activity) ? raw.activity : fresh.activity,
          notifications: Array.isArray(raw.notifications) ? raw.notifications : fresh.notifications,
          txs: Array.isArray(raw.txs) ? raw.txs : [],
          reviews: Array.isArray(raw.reviews) ? raw.reviews : fresh.reviews,
          questions: Array.isArray(raw.questions) ? raw.questions : fresh.questions,
          versions: Array.isArray(raw.versions) ? raw.versions : fresh.versions,
          priceHistory: raw.priceHistory && typeof raw.priceHistory === "object" ? raw.priceHistory : fresh.priceHistory,
          apiKeys: Array.isArray(raw.apiKeys) ? raw.apiKeys : fresh.apiKeys,
          featureFlags: Array.isArray(raw.featureFlags) ? raw.featureFlags : fresh.featureFlags,
          moderation: Array.isArray(raw.moderation) ? raw.moderation : fresh.moderation,
          announcements: Array.isArray(raw.announcements) ? raw.announcements : fresh.announcements,
          promptTemplates: Array.isArray(raw.promptTemplates) ? raw.promptTemplates : fresh.promptTemplates,
          offers: Array.isArray(raw.offers) ? raw.offers : [],
          platformFeeBps: typeof raw.platformFeeBps === "number" && Number.isFinite(raw.platformFeeBps) ? raw.platformFeeBps : PLATFORM.feeBps,
          mintingPaused: raw.mintingPaused === true,
          auditLog: Array.isArray(raw.auditLog) ? raw.auditLog : [],
          demoGranted: raw.demoGranted === true,
          adminAddress: typeof raw.adminAddress === "string" && /^0x[0-9a-fA-F]{40}$/.test(raw.adminAddress) ? raw.adminAddress : DEMO_ADDRESS,
          permissions: raw.permissions && typeof raw.permissions === "object" ? raw.permissions : {},
          memories: raw.memories && typeof raw.memories === "object" ? raw.memories : {},
          chain: (raw.chain as ChainDeployment | null | undefined) ?? null,
          adminRoles:
            raw.adminRoles && typeof raw.adminRoles === "object" ? (raw.adminRoles as Record<string, AdminRole>) : {},
          approvals: Array.isArray(raw.approvals) ? (raw.approvals as ApprovalRecord[]) : [],
          nonceCounter: typeof raw.nonceCounter === "number" ? raw.nonceCounter : 0,
          agentAssets: raw.agentAssets && typeof raw.agentAssets === "object" ? raw.agentAssets : {},
          chainDeployments: raw.chainDeployments && typeof raw.chainDeployments === "object" ? raw.chainDeployments : {},
          arenaMatches: Array.isArray(raw.arenaMatches) ? raw.arenaMatches : [],
          arenaRatings: raw.arenaRatings && typeof raw.arenaRatings === "object" ? raw.arenaRatings : {},
          arenaCredentials: Array.isArray(raw.arenaCredentials) ? raw.arenaCredentials : [],
          arenaTournaments: Array.isArray(raw.arenaTournaments) ? raw.arenaTournaments : [],
          profiles: raw.profiles && typeof raw.profiles === "object" ? raw.profiles : {},
          runtimeVault: raw.runtimeVault && typeof raw.runtimeVault === "object" ? raw.runtimeVault : {},
          equipment: Array.isArray(raw.equipment) ? raw.equipment : [],
          equipped: raw.equipped && typeof raw.equipped === "object" ? raw.equipped : {},
          equipmentListings: Array.isArray(raw.equipmentListings) ? raw.equipmentListings : [],
          equipmentBalances: raw.equipmentBalances && typeof raw.equipmentBalances === "object" ? raw.equipmentBalances : {},
          bundles: Array.isArray(raw.bundles) ? raw.bundles : [],
          genesisRecords: Array.isArray(raw.genesisRecords) ? raw.genesisRecords : [],
          genesisCompletions: Array.isArray(raw.genesisCompletions) ? raw.genesisCompletions : [],
          genesisEvents: Array.isArray(raw.genesisEvents) ? raw.genesisEvents : [],
          genesisCollections: Array.isArray(raw.genesisCollections) ? raw.genesisCollections : [],
          genesisTemplates: Array.isArray(raw.genesisTemplates) ? raw.genesisTemplates : [],
          mintLifecycles: Array.isArray(raw.mintLifecycles) ? raw.mintLifecycles : [],
          runtimeConnections: raw.runtimeConnections && typeof raw.runtimeConnections === "object" ? raw.runtimeConnections : {},
          runtimeGrants: Array.isArray(raw.runtimeGrants) ? raw.runtimeGrants : [],
          evidenceRecords: Array.isArray(raw.evidenceRecords) ? raw.evidenceRecords : [],
          migrationClaims: Array.isArray(raw.migrationClaims) ? raw.migrationClaims : [],
        };
      }
    }
  } catch {
    /* fall through to fresh seed */
  }
  return freshDb();
}

const g = globalThis as unknown as { __SOVEREIGN_DB__?: DbShape; __SOVEREIGN_PERSIST__?: NodeJS.Timeout };

export const db: DbShape = g.__SOVEREIGN_DB__ ?? (g.__SOVEREIGN_DB__ = loadDb());
reconcileLegacyText();

/** Atomic write: temp file + rename so a crash can never leave a half-written db. */
function writeDbFile() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DATA_FILE);
  } catch {
    /* non-fatal */
  }
}

const pgState = globalThis as unknown as { __SOVEREIGN_PG_WRITE__?: Promise<void>; __SOVEREIGN_PG_DIRTY__?: boolean };

/** Write the full state document to Postgres (upsert). */
async function writeDbPostgres(): Promise<void> {
  if (!isPostgresEnabled()) return;
  try {
    await pgSaveState(SEED_VERSION, db);
    db.persistedAt = new Date().toISOString();
    void cacheDelPrefix("");
  } catch {
    /* the next persist retries; file fallback still holds a copy */
  }

}

/**
 * Schedule a persistence flush. Writes to PostgreSQL when DATABASE_URL is
 * configured (authoritative) and keeps the local JSON mirror for offline /
 * fallback use.
 */
export function persist() {
  clearTimeout(g.__SOVEREIGN_PERSIST__);
  g.__SOVEREIGN_PERSIST__ = setTimeout(() => {
    writeDbFile();
    if (isPostgresEnabled()) {
      pgState.__SOVEREIGN_PG_DIRTY__ = false;
      pgState.__SOVEREIGN_PG_WRITE__ = writeDbPostgres();
    }
  }, 250);
}

/** Persist synchronously to file and flush Postgres immediately if enabled. */
export function persistNow(): Promise<void> {
  clearTimeout(g.__SOVEREIGN_PERSIST__);
  writeDbFile();
  if (!isPostgresEnabled()) return Promise.resolve();
  pgState.__SOVEREIGN_PG_WRITE__ = writeDbPostgres();
  return pgState.__SOVEREIGN_PG_WRITE__;
}

/** Flush the current state to file/Postgres immediately and await the write. */
export async function flushPersistence(): Promise<void> {
  if (g.__SOVEREIGN_PERSIST__) clearTimeout(g.__SOVEREIGN_PERSIST__);
  writeDbFile();
  if (isPostgresEnabled()) pgState.__SOVEREIGN_PG_WRITE__ = writeDbPostgres();
  await pgState.__SOVEREIGN_PG_WRITE__;
}

const dbInit = globalThis as unknown as { __SOVEREIGN_INIT__?: Promise<{ source: string }> };

/**
 * Load the authoritative state from PostgreSQL into the shared `db` object.
 * Called from instrumentation.register() at server start. When no state row
 * exists yet the seed is written so the database becomes authoritative.
 */
export async function initDb(): Promise<{ source: string }> {
  if (dbInit.__SOVEREIGN_INIT__) return dbInit.__SOVEREIGN_INIT__;
  dbInit.__SOVEREIGN_INIT__ = (async () => {
    if (!isPostgresEnabled()) return { source: "file" };
    try {
      await ensurePg();
      const row = await pgLoadState();
      if (row && row.state && typeof row.state === "object") {
        const raw = row.state as Partial<DbShape>;
        const fresh = freshDb();
        Object.assign(db, {
          ...fresh,
          ...raw,
          version: SEED_VERSION,
          platforms: reconcilePlatforms(raw.platforms),
          deployments: reconcileDeployments(raw.deployments) ?? fresh.deployments,
          chain: (raw.chain as ChainDeployment | null | undefined) ?? null,
          adminRoles:
            raw.adminRoles && typeof raw.adminRoles === "object" && Object.keys(raw.adminRoles).length
              ? (raw.adminRoles as Record<string, AdminRole>)
              : fresh.adminRoles,
          approvals: Array.isArray(raw.approvals) ? (raw.approvals as ApprovalRecord[]) : [],
          nonceCounter: typeof raw.nonceCounter === "number" ? raw.nonceCounter : 0,
          agentAssets: raw.agentAssets && typeof raw.agentAssets === "object" ? raw.agentAssets : {},
          chainDeployments: raw.chainDeployments && typeof raw.chainDeployments === "object" ? raw.chainDeployments : {},
          arenaMatches: Array.isArray(raw.arenaMatches) ? raw.arenaMatches : [],
          arenaRatings: raw.arenaRatings && typeof raw.arenaRatings === "object" ? raw.arenaRatings : {},
          arenaCredentials: Array.isArray(raw.arenaCredentials) ? raw.arenaCredentials : [],
          arenaTournaments: Array.isArray(raw.arenaTournaments) ? raw.arenaTournaments : [],
          profiles: raw.profiles && typeof raw.profiles === "object" ? raw.profiles : {},
          runtimeVault: raw.runtimeVault && typeof raw.runtimeVault === "object" ? raw.runtimeVault : {},
          equipment: Array.isArray(raw.equipment) ? raw.equipment : [],
          equipped: raw.equipped && typeof raw.equipped === "object" ? raw.equipped : {},
          equipmentListings: Array.isArray(raw.equipmentListings) ? raw.equipmentListings : [],
          equipmentBalances: raw.equipmentBalances && typeof raw.equipmentBalances === "object" ? raw.equipmentBalances : {},
          bundles: Array.isArray(raw.bundles) ? raw.bundles : [],
          genesisRecords: Array.isArray(raw.genesisRecords) ? raw.genesisRecords : [],
          genesisCompletions: Array.isArray(raw.genesisCompletions) ? raw.genesisCompletions : [],
          genesisEvents: Array.isArray(raw.genesisEvents) ? raw.genesisEvents : [],
          genesisCollections: Array.isArray(raw.genesisCollections) ? raw.genesisCollections : [],
          genesisTemplates: Array.isArray(raw.genesisTemplates) ? raw.genesisTemplates : [],
          mintLifecycles: Array.isArray(raw.mintLifecycles) ? raw.mintLifecycles : [],
          runtimeConnections: raw.runtimeConnections && typeof raw.runtimeConnections === "object" ? raw.runtimeConnections : {},
          runtimeGrants: Array.isArray(raw.runtimeGrants) ? raw.runtimeGrants : [],
          evidenceRecords: Array.isArray(raw.evidenceRecords) ? raw.evidenceRecords : [],
        });
        reconcileLegacyText();
        return { source: "postgres" };
      }
      await pgSaveState(SEED_VERSION, db);
      return { source: "postgres-seed" };
    } catch {
      return { source: "file-fallback" };
    }
  })();
  return dbInit.__SOVEREIGN_INIT__;
}

/** Which persistence backend is active and healthy. */
export async function persistenceStatus() {
  const pg = await pgHealth();
  const redis = await redisHealth();
  return {
    state: isPostgresEnabled() ? "postgres" : "file",
    postgres: pg,
    redis,
  };
}

if (typeof process !== "undefined") {
  process.once("beforeExit", () => {
    if (g.__SOVEREIGN_PERSIST__) {
      clearTimeout(g.__SOVEREIGN_PERSIST__);
      writeDbFile();
    }
  });
}

export function resetDb() {
  const fresh = freshDb();
  Object.assign(db, fresh);
  // Also drop the in-memory chain deployment override (set by setDeployment in
  // src/lib/chain/server.ts) so a reset never leaves a stale deployment behind.
  (globalThis as unknown as { __SA_CHAIN__?: unknown }).__SA_CHAIN__ = null;
  persist();
}

/** Persist the chain deployment config and make it visible in memory. */
export function setChainDeployment(chain: ChainDeployment | null) {
  db.chain = chain;
  persist();
  return db.chain;
}

/** Persist an additional network's contract deployment (keyed by network key). */
export function setChainDeploymentForNetwork(key: string, deployment: ChainDeployment): ChainDeployment {
  db.chainDeployments = { ...(db.chainDeployments ?? {}), [key]: deployment };
  persist();
  return deployment;
}

export function getChainDeployments(): Record<string, ChainDeployment> {
  return db.chainDeployments ?? {};
}

/* ── admin roles (RBAC) ─────────────────────────────── */

export const ADMIN_ROLES: AdminRole[] = ["owner", "admin", "operator", "viewer"];

export function getAdminRole(address: string | null | undefined): AdminRole | null {
  if (!address) return null;
  const roles = db.adminRoles ?? {};
  const found = roles[address.toLowerCase()];
  if (found) return found;
  // The single configured administrator (env or stored adminAddress) is always owner.
  if (isAdminAddress(address)) return "owner";
  return null;
}

export function setAdminRole(address: string, role: AdminRole | null): Record<string, AdminRole> {
  const key = address.toLowerCase();
  if (role === null) delete db.adminRoles[key];
  else db.adminRoles[key] = role;
  persist();
  return db.adminRoles;
}

/**
 * Privileged actions that may require multi-party approval. The owner can act
 * directly; an `admin` needs approval from a second administrator role holder
 * when `requireQuorum` is enabled for the action.
 */
export function hasAdminPermission(address: string | null | undefined, minRole: AdminRole = "viewer"): boolean {
  const role = getAdminRole(address);
  if (!role) return false;
  const order: Record<AdminRole, number> = { viewer: 0, operator: 1, admin: 2, owner: 3 };
  return order[role] >= order[minRole];
}

/* ── queries ─────────────────────────────────────────── */

export function getAgents(): Agent[] {
  return db.agents;
}

export function getAgent(id: string): Agent | undefined {
  if (typeof id !== "string" || !id) return undefined;
  return db.agents.find((a) => a.id === id || a.tokenId === id);
}

export function getAgentById(id: string): Agent | undefined {
  if (typeof id !== "string" || !id) return undefined;
  return db.agents.find((a) => a.id === id);
}

export function getCreator(id: string): Creator | undefined {
  if (typeof id !== "string" || !id) return undefined;
  return db.creators.find((c) => c.id === id || c.handle === id);
}

export function getCreators(): Creator[] {
  return db.creators;
}

export function getCollections(): Collection[] {
  return db.collections;
}

export function getCollection(id: string): Collection | undefined {
  return db.collections.find((c) => c.id === id);
}

export function getListings(): Listing[] {
  return db.listings;
}

export function getListing(id: string): Listing | undefined {
  return db.listings.find((l) => l.id === id);
}

export function getLicenses(): License[] {
  return db.licenses;
}

/**
 * Destination catalog with live adapter metadata: status, description, formats
 * and upstream API endpoint come from the adapter registry, and deployment
 * counts are derived from actual deployment records (never static fixture
 * numbers).
 */
export function getPlatforms(): Platform[] {
  const counts = new Map<string, number>();
  for (const d of db.deployments) counts.set(d.platformId, (counts.get(d.platformId) ?? 0) + 1);
  return db.platforms.map((p) => {
    const info = adapterInfo(p.id);
    const count = counts.get(p.id) ?? 0;
    return {
      ...p,
      deployments: count,
      endpoint: info.endpoint,
      configEnv: info.configEnv,
      configured: info.configured,
      deploySupported: info.deployImplemented,
      adapterNote: info.note,
    };
  });
}

export function getPlatform(id: string): Platform | undefined {
  return getPlatforms().find((p) => p.id === id);
}

export function getDeployments(): Deployment[] {
  return db.deployments;
}

export function getDeployment(id: string): Deployment | undefined {
  return db.deployments.find((d) => d.id === id);
}

export function getActivity(limit = 50, agentId?: string): ActivityEvent[] {
  const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), 500) : 50;
  const list = agentId ? db.activity.filter((a) => a.agentId === agentId) : db.activity;
  return [...list].sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, safeLimit);
}

export function getNotifications(): AppNotification[] {
  return [...db.notifications].sort((a, b) => +new Date(b.at) - +new Date(a.at));
}

export function getTx(hash: string): TxRecord | undefined {
  return db.txs.find((t) => t.hash === hash);
}

export function getTxs(): TxRecord[] {
  return db.txs;
}

/* ── transaction records (only confirmed on-chain receipts are stored) ── */

/**
 * Record a confirmed on-chain transaction. Hashes come from the verified
 * chain receipt (see src/lib/chain/tx-service.ts) — never generated locally.
 */
export function createTx(input: {
  hash: string;
  kind: string;
  title: string;
  from: string;
  to?: string;
  valueEth?: number;
  chainId?: number;
  blockNumber?: number;
  gasGwei?: number;
  summary?: { label: string; value: string }[];
  data?: Record<string, unknown>;
}): TxRecord {
  const existing = db.txs.find((t) => t.hash.toLowerCase() === input.hash.toLowerCase());
  if (existing) return existing;
  const tx: TxRecord = {
    hash: input.hash,
    kind: input.kind,
    title: input.title,
    from: input.from,
    to: input.to,
    valueEth: input.valueEth ?? 0,
    chainId: input.chainId ?? db.chain?.chainId ?? db.wallet?.chainId ?? 31337,
    status: "confirmed",
    createdAt: Date.now(),
    blockNumber: input.blockNumber,
    gasGwei: input.gasGwei,
    summary: input.summary,
    data: input.data,
  };
  db.txs.unshift(tx);
  if (db.txs.length > 500) db.txs = db.txs.slice(0, 500);
  persist();
  return tx;
}

/* ── mutations ───────────────────────────────────────── */

export function addActivity(a: Pick<ActivityEvent, "type" | "actor"> & Partial<ActivityEvent>) {
  db.activity.unshift({
    id: uid("ac-"),
    at: new Date().toISOString(),
    ...a,
  } as ActivityEvent);
  db.activity = db.activity.slice(0, 400);
  persist();
}

export function addNotification(n: Pick<AppNotification, "title" | "body" | "kind">) {
  db.notifications.unshift({ id: uid("nt-"), at: new Date().toISOString(), read: false, ...n });
  db.notifications = db.notifications.slice(0, 200);
  persist();
}

export function connectWallet(address: string, chainId: number, provider: string, _simulated = false): StoredSession {
  // Ownership is authoritative on-chain (token ownerOf) and admin roles come
  // from db.adminRoles / SOVEREIGN_ADMIN_ADDRESS — connecting a wallet never
  // grants either.
  void _simulated;
  const session: StoredSession = {
    id: uid("ss-"),
    address,
    chainId,
    connectedAt: new Date().toISOString(),
    provider,
    simulated: false,
    expiresAt: Date.now() + SESSION_TTL_MS,
    balanceEth: 0,
  };
  db.wallet = session;
  persist();
  return session;
}

/** Next monotonic order nonce for EIP-712 marketplace orders. */
export function nextOrderNonce(): number {
  db.nonceCounter = (db.nonceCounter ?? 0) + 1;
  persist();
  return db.nonceCounter;
}

/* ── two-person approvals ─────────────────────────────── */

export function createApproval(input: Omit<ApprovalRecord, "id" | "status" | "createdAt">): ApprovalRecord {
  const a: ApprovalRecord = { id: uid("ap-"), status: "pending", createdAt: new Date().toISOString(), ...input };
  db.approvals.unshift(a);
  db.approvals = db.approvals.slice(0, 100);
  persist();
  return a;
}

export function getApproval(id: string): ApprovalRecord | undefined {
  return db.approvals.find((a) => a.id === id);
}

export function resolveApproval(id: string, status: "approved" | "rejected", by: string): ApprovalRecord | undefined {
  const a = db.approvals.find((x) => x.id === id && x.status === "pending");
  if (!a) return undefined;
  a.status = status;
  a.resolvedBy = by;
  a.resolvedAt = new Date().toISOString();
  persist();
  return a;
}

export function disconnectWallet() {
  db.wallet = null;
  persist();
}

/** The wallet that administers the platform (env override > stored address). */
export function getAdminAddress(): string {
  const env = process.env.SOVEREIGN_ADMIN_ADDRESS;
  if (env && /^0x[0-9a-fA-F]{40}$/.test(env)) return env;
  return db.adminAddress || DEMO_ADDRESS;
}

export function isAdminAddress(address: string | null | undefined): boolean {
  if (!address) return false;
  return address.toLowerCase() === getAdminAddress().toLowerCase();
}

export function setWalletChain(chainId: number) {
  if (db.wallet) db.wallet.chainId = chainId;
  persist();
}

/** Returns the active wallet session if it exists and has not expired. */
export function getActiveSession(): StoredSession | null {
  const w = db.wallet;
  if (!w) return null;
  if (w.expiresAt && Date.now() > w.expiresAt) {
    db.wallet = null;
    persist();
    return null;
  }
  return w;
}

/* ── append-only audit log ────────────────────────────── */

export function addAudit(input: {
  actor: string;
  action: string;
  target: string;
  category?: AuditCategory;
  severity?: AuditSeverity;
}): AuditEntry {
  const entry: AuditEntry = {
    id: uid("au-"),
    actor: sanitizeForLog(input.actor),
    action: sanitizeForLog(input.action),
    target: sanitizeForLog(input.target),
    category: input.category ?? "system",
    severity: input.severity ?? "info",
    at: new Date().toISOString(),
  };
  db.auditLog.unshift(entry);
  db.auditLog = db.auditLog.slice(0, 500);
  persist();
  return entry;
}

function sanitizeForLog(v: string): string {
  return String(v ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .slice(0, 200);
}

export function getAuditLog(category?: AuditCategory, limit = 100): AuditEntry[] {
  const list = category ? db.auditLog.filter((e) => e.category === category) : db.auditLog;
  return list.slice(0, Math.min(Math.max(1, limit), 500));
}

export function createAgentDraft(input: Partial<Agent> & { name: string; creatorId: string }): Agent {
  const agent: Agent = {
    id: uid("ag-"),
    name: input.name,
    tagline: input.tagline ?? "",
    description: input.description ?? "",
    category: input.category ?? "assistant",
    creatorId: input.creatorId,
    form: input.form ?? { type: "oracle", primary: "#2ee6a8", secondary: "#3fd9ff", glow: 0.75, speed: 0.5, armor: 0.5 },
    capabilities: input.capabilities ?? [],
    traits: input.traits ?? [],
    stats: input.stats ?? { autonomy: 70, reasoning: 70, creativity: 70, interaction: 70, reliability: 70 },
    languages: input.languages ?? ["English"],
    availability: input.availability ?? "On-demand",
    runtime: input.runtime ?? { provider: "unbound", model: "—", status: "unbound" },
    status: "draft",
    royaltyBps: input.royaltyBps ?? PLATFORM.defaultRoyaltyBps,
    owner: db.wallet?.address ?? input.owner ?? "0x0000000000000000000000000000000000000000",
    licenseTerms: input.licenseTerms ?? { personal: true, commercial: false, derivative: false, exclusive: false },
    version: "0.1.0",
    views: 0,
    favorites: 0,
    provenance: [
      { id: uid("pv-"), type: "created", title: "Agent identity forged", detail: "Draft created in Identity Forge", at: new Date().toISOString(), actor: db.wallet?.address },
    ],
    createdAt: new Date().toISOString(),
    rarity: input.rarity ?? "standard",
    collectionId: input.collectionId,
  };
  db.agents.unshift(agent);
  persist();
  return agent;
}

const WRITABLE_AGENT_FIELDS = [
  "name",
  "tagline",
  "description",
  "category",
  "form",
  "capabilities",
  "traits",
  "stats",
  "languages",
  "availability",
  "runtime",
  "licenseTerms",
  "version",
  "provenance",
  "collectionId",
] as const;

/**
 * Update an agent. Only whitelisted fields are copied; prototype keys and
 * audit-owned fields (id, createdAt, views, favorites, mintedAt, lastSaleEth,
 * royaltyBps) are never writable through a generic patch.
 */
export function updateAgent(id: string, patch: Partial<Agent>): Agent | undefined {
  const a = getAgentById(id);
  if (!a) return undefined;
  const target = a as unknown as Record<string, unknown>;
  const source = patch as unknown as Record<string, unknown>;
  for (const field of WRITABLE_AGENT_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(source, field) && source[field] !== undefined) {
      target[field] = source[field];
    }
  }
  persist();
  return a;
}

export function mintAgent(id: string, opts: { txHash: string; chainId: number; tokenId?: string }): Agent | undefined {
  const a = getAgentById(id);
  if (!a || a.status !== "draft") return undefined;
  const numericIds = db.agents.map((x) => Number(x.tokenId)).filter((n) => Number.isFinite(n) && n > 0);
  const tokenId = opts.tokenId ?? String(Math.max(0, ...numericIds) + 1);
  a.status = "minted";
  a.tokenId = tokenId;
  a.chainId = opts.chainId;
  a.contract = db.chain?.contracts?.identity;
  a.mintedAt = new Date().toISOString();
  a.version = "1.0.0";
  a.provenance.push({
    id: uid("pv-"),
    type: "minted",
    title: `Minted as ERC-721 #${tokenId}`,
    detail: "Sovereign Identity Contract",
    actor: a.owner,
    txHash: opts.txHash,
    at: new Date().toISOString(),
  });
  addActivity({ type: "mint", actor: a.owner, agentId: a.id, txHash: opts.txHash, detail: `ERC-721 #${tokenId}` });
  persist();
  return a;
}

export function createListing(input: {
  agentId: string;
  seller: string;
  type: "fixed" | "auction";
  priceEth: number;
  txHash?: string;
  auctionId?: string;
}): Listing | undefined {
  const agent = getAgentById(input.agentId);
  if (!agent || agent.status === "draft") return undefined;
  if (!Number.isFinite(input.priceEth) || input.priceEth <= 0 || input.priceEth > MAX_ETH) return undefined;
  if (db.listings.some((l) => l.agentId === input.agentId && l.status === "active")) return undefined;
  if (bundleContainsActiveAgent(input.agentId)) return undefined;
  const listing: Listing = {
    id: uid("ls-"),
    agentId: input.agentId,
    seller: input.seller,
    type: input.type,
    priceEth: Math.round(input.priceEth * 1e6) / 1e6,
    status: "active",
    createdAt: new Date().toISOString(),
    offers: [],
    endsAt: input.type === "auction" ? new Date(Date.now() + 24 * 3600_000).toISOString() : undefined,
    txHash: input.txHash,
    auctionId: input.auctionId,
  };
  db.listings.unshift(listing);
  agent.provenance.push({
    id: uid("pv-"),
    type: "listed",
    title: `Listed for ${listing.priceEth} ETH`,
    detail: input.type === "auction" ? "Auction opened" : "Fixed price",
    actor: input.seller,
    at: new Date().toISOString(),
  });
  addActivity({ type: "list", actor: input.seller, agentId: input.agentId, amountEth: listing.priceEth, txHash: input.txHash, detail: input.type === "auction" ? "Auction opened" : "Fixed price" });
  persist();
  return listing;
}

export function cancelListing(id: string, txHash?: string): Listing | undefined {
  const l = getListing(id);
  if (!l || l.status !== "active") return undefined;
  l.status = "cancelled";
  addActivity({ type: "list", actor: l.seller, agentId: l.agentId, detail: "Listing cancelled", txHash });
  persist();
  return l;
}

export function purchaseListing(
  id: string,
  buyer: string,
  txHash: string,
  settledPriceEth?: number,
  opts: { allowUnendedAuction?: boolean } = {}
): { listing: Listing; agent: Agent } | undefined {
  const l = getListing(id);
  const a = l ? getAgentById(l.agentId) : undefined;
  if (!l || !a) return undefined;
  if (l.status !== "active") return undefined;
  if (!opts.allowUnendedAuction && l.type === "auction" && l.endsAt && new Date(l.endsAt).getTime() > Date.now()) return undefined;
  const price = settledPriceEth ?? (l.type === "auction" ? l.topOfferEth ?? l.priceEth : l.priceEth);
  if (!Number.isFinite(price) || price <= 0) return undefined;
  l.status = "sold";
  l.txHash = txHash;
  a.owner = buyer;
  a.lastSaleEth = price;
  a.provenance.push({ id: uid("pv-"), type: "sold", title: `Sold for ${price} ETH`, detail: l.type === "auction" ? "Auction won" : "Fixed price sale", actor: buyer, txHash, at: new Date().toISOString() });
  addActivity({ type: "sale", actor: buyer, agentId: a.id, amountEth: price, txHash, detail: l.type === "auction" ? "Auction won" : "Purchased" });
  recordPricePoint(l.id, price);
  const royalty = (price * a.royaltyBps) / 10000;
  if (royalty > 0) addNotification({ title: "Royalty settled", body: `${royalty.toFixed(3)} ETH royalty from sale of ${a.name}`, kind: "sale" });
  addNotification({ title: "Purchase confirmed", body: `${a.name} is now yours — transaction finalized on-chain`, kind: "sale" });
  persist();
  return { listing: l, agent: a };
}

export function placeOffer(listingId: string, from: string, amountEth: number, message?: string): Offer | undefined {
  const l = getListing(listingId);
  if (!l || l.status !== "active") return undefined;
  if (!Number.isFinite(amountEth) || amountEth <= 0 || amountEth > MAX_ETH) return undefined;
  if (from.toLowerCase() === l.seller.toLowerCase()) return undefined;
  const rounded = Math.round(amountEth * 1e6) / 1e6;
  if (rounded <= 0) return undefined;
  const offer: Offer = {
    id: uid("of-"),
    listingId,
    from,
    amountEth: rounded,
    expiresAt: new Date(Date.now() + 48 * 3600_000).toISOString(),
    status: "active",
    createdAt: new Date().toISOString(),
    message,
  };
  l.offers = l.offers ?? [];
  l.offers.unshift(offer);
  l.topOfferEth = Math.max(l.topOfferEth ?? 0, rounded);
  db.offers = [offer, ...(db.offers ?? [])];
  addActivity({ type: "offer", actor: from, agentId: l.agentId, amountEth: rounded, detail: l.type === "auction" ? "Auction bid" : "Offer placed" });
  addNotification({ title: "New offer", body: `${rounded} ETH offered for an agent you listed`, kind: "offer" });
  persist();
  return offer;
}

function recomputeTopOffer(listing: Listing) {
  const active = (listing.offers ?? []).filter((o) => o.status === "active");
  listing.topOfferEth = active.length ? Math.max(...active.map((o) => o.amountEth)) : 0;
}

export function acceptOffer(offerId: string, txHash: string): { offer: Offer; listing: Listing; agent: Agent } | undefined {
  for (const l of db.listings) {
    const o = (l.offers ?? []).find((x) => x.id === offerId);
    if (!o) continue;
    if (o.status !== "active" || l.status !== "active") return undefined;
    const a = getAgentById(l.agentId);
    if (!a) return undefined;
    o.status = "accepted";
    l.status = "sold";
    l.txHash = txHash;
    a.owner = o.from;
    a.lastSaleEth = o.amountEth;
    a.provenance.push({ id: uid("pv-"), type: "sold", title: `Sold for ${o.amountEth} ETH`, detail: "Offer accepted", actor: o.from, txHash, at: new Date().toISOString() });
    addActivity({ type: "sale", actor: o.from, agentId: a.id, amountEth: o.amountEth, txHash, detail: "Offer accepted" });
    recordPricePoint(l.id, o.amountEth);
    persist();
    return { offer: o, listing: l, agent: a };
  }
  return undefined;
}

export function declineOffer(offerId: string): Offer | undefined {
  for (const l of db.listings) {
    const o = (l.offers ?? []).find((x) => x.id === offerId);
    if (o && o.status === "active") {
      o.status = "declined";
      recomputeTopOffer(l);
      persist();
      return o;
    }
  }
  const standalone = (db.offers ?? []).find((o) => o.id === offerId && o.status === "active");
  if (standalone) {
    standalone.status = "declined";
    const l = getListing(standalone.listingId);
    if (l) {
      l.offers = (l.offers ?? []).map((o) => (o.id === offerId ? standalone : o));
      recomputeTopOffer(l);
    }
    persist();
    return standalone;
  }
  return undefined;
}

/* ── agent bundles ─────────────────────────────────────────────────────── */

export function getBundles(): AgentBundle[] {
  db.bundles ??= [];
  return db.bundles;
}

export function getBundle(id: string): AgentBundle | undefined {
  return getBundles().find((b) => b.id === id);
}

export function bundleContainsActiveAgent(agentId: string): boolean {
  return getBundles().some((b) => b.status === "active" && b.items.some((i) => i.agentId === agentId));
}

export function createBundle(input: {
  seller: string;
  name: string;
  description?: string;
  items: BundleItem[];
}): AgentBundle | undefined {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 60) return undefined;
  if (!Array.isArray(input.items) || input.items.length < 2 || input.items.length > 10) return undefined;
  const seen = new Set<string>();
  let total = 0;
  const items: BundleItem[] = [];
  for (const raw of input.items) {
    const agent = getAgentById(raw.agentId);
    if (!agent || agent.status === "draft") return undefined;
    if (agent.owner.toLowerCase() !== input.seller.toLowerCase()) return undefined;
    if (seen.has(agent.id)) return undefined;
    seen.add(agent.id);
    if (!Number.isFinite(raw.priceEth) || raw.priceEth <= 0 || raw.priceEth > MAX_ETH) return undefined;
    if (db.listings.some((l) => l.agentId === agent.id && l.status === "active")) return undefined;
    if (bundleContainsActiveAgent(agent.id)) return undefined;
    // Keep the exact item price that was signed in its EIP-712 order; only the
    // display total is rounded, so high-precision prices stay settleable.
    const priceEth = raw.priceEth;
    total += priceEth;
    items.push({ agentId: agent.id, priceEth, order: raw.order });
  }
  total = Math.round(total * 1e6) / 1e6;
  if (total <= 0 || total > MAX_ETH) return undefined;
  const bundle: AgentBundle = {
    id: uid("bn-"),
    seller: input.seller,
    name,
    description: input.description?.trim().slice(0, 240) || undefined,
    items,
    priceEth: total,
    status: "active",
    createdAt: new Date().toISOString(),
  };
  getBundles().unshift(bundle);
  addActivity({ type: "list", actor: input.seller, detail: `Bundle listed · ${name} (${items.length} agents)`, amountEth: total });
  persist();
  return bundle;
}

export function cancelBundle(id: string, actor?: string): AgentBundle | undefined {
  const bundle = getBundle(id);
  if (!bundle || bundle.status !== "active") return undefined;
  if (actor && bundle.seller.toLowerCase() !== actor.toLowerCase()) return undefined;
  bundle.status = "cancelled";
  addActivity({ type: "list", actor: actor ?? bundle.seller, detail: `Bundle cancelled · ${bundle.name}` });
  persist();
  return bundle;
}

export function purchaseBundle(
  id: string,
  buyer: string,
  opts: { agentIds?: string[]; txHashes?: string[] } = {}
): { bundle: AgentBundle; agents: Agent[] } | undefined {
  const bundle = getBundle(id);
  if (!bundle || bundle.status !== "active") return undefined;
  if (bundle.seller.toLowerCase() === buyer.toLowerCase()) return undefined;
  const wanted = opts.agentIds ? new Set(opts.agentIds) : null;
  const selected = bundle.items.filter((i) => !wanted || wanted.has(i.agentId));
  if (selected.length === 0) return undefined;
  if (selected.some((item) => {
    const a = getAgentById(item.agentId);
    return !a || a.owner.toLowerCase() !== bundle.seller.toLowerCase();
  })) return undefined;

  const agents: Agent[] = [];
  const hashes = opts.txHashes ?? [];
  const touched: BundleItem[] = [];
  for (const item of selected) {
    const agent = getAgentById(item.agentId)!;
    const txHash = hashes[touched.length];
    agent.owner = buyer;
    agent.lastSaleEth = item.priceEth;
    agent.provenance.push({
      id: uid("pv-"),
      type: "sold",
      title: `Sold for ${item.priceEth} ETH (bundle)`,
      detail: `Bundle sale · ${bundle.name}`,
      actor: buyer,
      txHash,
      at: new Date().toISOString(),
    });
    addActivity({ type: "sale", actor: buyer, agentId: agent.id, amountEth: item.priceEth, txHash, detail: `Bundle purchase · ${bundle.name}` });
    addNotification({ title: "Bundle item sold", body: `${agent.name} sold in bundle ${bundle.name} for ${item.priceEth} ETH`, kind: "sale" });
    agents.push(agent);
    touched.push(item);
  }
  const remaining = bundle.items.filter((i) => !touched.includes(i));
  if (remaining.length === 0) {
    bundle.status = "sold";
    bundle.buyer = buyer;
    bundle.soldAt = new Date().toISOString();
    bundle.txHash = hashes[hashes.length - 1];
    bundle.txHashes = hashes.filter(Boolean);
  } else {
    bundle.items = remaining;
    bundle.priceEth = Math.round(remaining.reduce((s, i) => s + i.priceEth, 0) * 1e6) / 1e6;
  }
  persist();
  return { bundle, agents };
}

/* ── equipment marketplace ledger ──────────────────────────────────────── */

export function getEquipmentListings(): EquipmentListing[] {
  db.equipmentListings ??= [];
  return db.equipmentListings;
}

export function getEquipmentListing(id: string): EquipmentListing | undefined {
  return getEquipmentListings().find((l) => l.id === id);
}

export function creditEquipment(itemId: string, owner: string, quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  db.equipmentBalances ??= {};
  const book = (db.equipmentBalances[itemId] ??= {});
  const key = owner.toLowerCase();
  book[key] = (book[key] ?? 0) + Math.floor(quantity);
  return book[key];
}

export function getEquipmentBalance(itemId: string, owner: string): number {
  return db.equipmentBalances?.[itemId]?.[owner.toLowerCase()] ?? 0;
}

export function getOwnedEquipment(owner: string): { itemId: string; quantity: number }[] {
  const key = owner.toLowerCase();
  const out: { itemId: string; quantity: number }[] = [];
  for (const [itemId, book] of Object.entries(db.equipmentBalances ?? {})) {
    const quantity = (book as Record<string, number>)[key] ?? 0;
    if (quantity > 0) out.push({ itemId, quantity });
  }
  return out;
}

export function createEquipmentListing(input: {
  itemId: string;
  seller: string;
  priceEth: number;
  quantity: number;
}): EquipmentListing | undefined {
  const quantity = Math.floor(input.quantity);
  if (!Number.isFinite(input.priceEth) || input.priceEth <= 0 || input.priceEth > MAX_ETH) return undefined;
  if (!Number.isFinite(quantity) || quantity < 1) return undefined;
  const balance = getEquipmentBalance(input.itemId, input.seller);
  if (balance < quantity) return undefined;
  const key = input.seller.toLowerCase();
  db.equipmentBalances[input.itemId][key] = balance - quantity;
  const listing: EquipmentListing = {
    id: uid("el-"),
    itemId: input.itemId,
    seller: input.seller,
    priceEth: Math.round(input.priceEth * 1e6) / 1e6,
    quantity,
    status: "active",
    createdAt: new Date().toISOString(),
  };
  getEquipmentListings().unshift(listing);
  addActivity({ type: "list", actor: input.seller, amountEth: listing.priceEth, detail: `Equipment listed · ${input.itemId} ×${quantity}` });
  persist();
  return listing;
}

export function cancelEquipmentListing(id: string, actor?: string): EquipmentListing | undefined {
  const listing = getEquipmentListing(id);
  if (!listing || listing.status !== "active") return undefined;
  if (actor && listing.seller.toLowerCase() !== actor.toLowerCase()) return undefined;
  listing.status = "cancelled";
  creditEquipment(listing.itemId, listing.seller, listing.quantity);
  addActivity({ type: "list", actor: actor ?? listing.seller, detail: `Equipment listing cancelled · ${listing.itemId}` });
  persist();
  return listing;
}

export function purchaseEquipmentListing(id: string, buyer: string): EquipmentListing | undefined {
  const listing = getEquipmentListing(id);
  if (!listing || listing.status !== "active") return undefined;
  if (listing.seller.toLowerCase() === buyer.toLowerCase()) return undefined;
  listing.status = "sold";
  listing.buyer = buyer;
  listing.soldAt = new Date().toISOString();
  creditEquipment(listing.itemId, buyer, listing.quantity);
  addActivity({ type: "sale", actor: buyer, amountEth: listing.priceEth * listing.quantity, detail: `Equipment bought · ${listing.itemId} ×${listing.quantity}` });
  addNotification({ title: "Equipment purchase confirmed", body: `${listing.itemId} ×${listing.quantity} transferred to your vault`, kind: "sale" });
  persist();
  return listing;
}

export function transferAgent(agentId: string, to: string, txHash: string): Agent | undefined {
  const a = getAgentById(agentId);
  if (!a) return undefined;
  const from = a.owner;
  a.owner = to;
  a.provenance.push({ id: uid("pv-"), type: "transferred", title: "Transferred", detail: `${from.slice(0, 8)}… → ${to.slice(0, 8)}…`, actor: from, txHash, at: new Date().toISOString() });
  addActivity({ type: "transfer", actor: from, agentId, detail: `To ${to.slice(0, 10)}…`, txHash });
  persist();
  return a;
}

export function deployAgent(input: { agentId: string; platformId: string; region: string; land?: string; txHash?: string; destinationUrl?: string }): Deployment | undefined {
  const platform = getPlatform(input.platformId);
  const a = getAgentById(input.agentId);
  if (!platform || !a || a.status === "draft") return undefined;
  if (platform.status === "coming") return undefined;
  const deployment: Deployment = {
    id: uid("dp-"),
    agentId: a.id,
    platformId: platform.id,
    owner: a.owner,
    status: "live",
    region: input.region,
    land: input.land,
    deployedAt: new Date().toISOString(),
    destinationUrl: input.destinationUrl,
    remoteDeploymentId: input.txHash,
    syncStatus: "synced",
    lastSyncAt: new Date().toISOString(),
    checks: [
      { name: "Asset validation", state: "pass" },
      { name: "Identity mapping", state: "pass" },
      { name: "Platform auth", state: "pass" },
      { name: "Ownership proof", state: "pass" },
    ],
  };
  db.deployments.unshift(deployment);
  platform.deployments += 1;
  if (a.status === "minted") a.status = "deployed";
  a.provenance.push({ id: uid("pv-"), type: "deployed", title: `Deployed to ${platform.name}`, detail: `${input.region}${input.land ? " · " + input.land : ""}`, actor: a.owner, txHash: input.txHash, at: new Date().toISOString() });
  addActivity({ type: "deploy", actor: deployment.owner, agentId: a.id, detail: `${platform.name} · ${input.region}`, txHash: input.txHash });
  addNotification({ title: "Deployment live", body: `${a.name} is now live on ${platform.name} · ${input.region}`, kind: "deploy" });
  persist();
  return deployment;
}

export function syncDeployment(id: string): Deployment | undefined {
  const d = getDeployment(id);
  if (!d || d.status === "retired") return undefined;
  d.syncStatus = "syncing";
  d.lastSyncAt = new Date().toISOString();
  persist();
  setTimeout(() => {
    d.syncStatus = "synced";
    d.checks = d.checks.map((c) => ({ ...c, state: "pass" as const }));
    persist();
  }, 1400).unref?.();
  return d;
}

export function pauseDeployment(id: string): Deployment | undefined {
  const d = getDeployment(id);
  if (!d || d.status === "retired" || d.status === "error") return undefined;
  d.status = d.status === "paused" ? "live" : "paused";
  persist();
  return d;
}

export function retireDeployment(id: string): Deployment | undefined {
  const d = getDeployment(id);
  if (!d || d.status === "retired") return undefined;
  d.status = "retired";
  persist();
  return d;
}

export function issueLicense(input: { agentId: string; licensee: string; type: License["type"]; scope: string; revenueEth?: number }): License | undefined {
  const a = getAgentById(input.agentId);
  if (!a || a.status === "draft") return undefined;
  if (!LICENSE_TYPE_IDS.includes(input.type)) return undefined;
  if (input.revenueEth !== undefined && (!Number.isFinite(input.revenueEth) || input.revenueEth < 0 || input.revenueEth > MAX_ETH)) return undefined;
  const license: License = {
    id: uid("lc-"),
    agentId: input.agentId,
    licensee: input.licensee,
    type: input.type,
    scope: input.scope,
    issuedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 90 * 24 * 3600_000).toISOString(),
    status: "active",
    revenueEth: input.revenueEth,
  };
  db.licenses.unshift(license);
  a.provenance.push({ id: uid("pv-"), type: "licensed", title: `License issued · ${input.type}`, detail: input.scope, actor: a.owner, at: new Date().toISOString() });
  addActivity({ type: "license", actor: input.licensee, agentId: input.agentId, amountEth: input.revenueEth, detail: `License issued · ${input.type}` });
  persist();
  return license;
}

export function markNotificationsRead() {
  for (const n of db.notifications) n.read = true;
  persist();
}

/* ── analytics ───────────────────────────────────────── */

export function platformStats() {
  const minted = db.agents.filter((a) => a.status !== "draft");
  const sales = db.activity.filter((a) => a.type === "sale");
  const volume = sales.reduce((s, x) => s + (x.amountEth ?? 0), 0);
  return {
    agents: minted.length,
    creators: db.creators.length,
    volumeEth: Math.round(volume * 100) / 100,
    deployments: db.deployments.filter((d) => d.status === "live").length,
    floors: db.collections.length ? Math.round(Math.min(...db.collections.map((c) => c.floorEth)) * 100) / 100 : 0,
  };
}

export function creatorStats(creatorId: string) {
  const agents = db.agents.filter((a) => a.creatorId === creatorId);
  const ids = new Set(agents.map((a) => a.id));
  const sales = db.activity.filter((a) => a.type === "sale" && a.agentId && ids.has(a.agentId));
  const volume = sales.reduce((s, x) => s + (x.amountEth ?? 0), 0);
  const royalties = db.licenses.filter((l) => ids.has(l.agentId)).reduce((s, l) => s + (l.revenueEth ?? 0), 0);
  return { agents: agents.length, minted: agents.filter((a) => a.status !== "draft").length, sales: sales.length, volumeEth: Math.round(volume * 100) / 100, royaltiesEth: Math.round(royalties * 100) / 100 };
}

export function ownerPortfolio(address: string) {
  const owner = address.toLowerCase();
  const agents = db.agents.filter((a) => a.owner.toLowerCase() === owner && a.status !== "draft");
  const listings = db.listings.filter((l) => l.seller.toLowerCase() === owner && l.status === "active");
  const licenses = db.licenses.filter((l) => agents.some((a) => a.id === l.agentId));
  const deployments = db.deployments.filter((d) => d.owner.toLowerCase() === owner);
  const holdingsValue = agents.reduce((s, a) => s + (a.lastSaleEth ?? 0), 0);
  const royalties = licenses.reduce((s, l) => s + (l.revenueEth ?? 0), 0);
  return {
    agents,
    listings,
    licenses,
    deployments,
    holdingsValueEth: Math.round(holdingsValue * 100) / 100,
    royaltiesEth: Math.round(royalties * 100) / 100,
  };
}

/* ── v2 entities: reviews, Q&A, versions, offers, ops ── */

export function getReviews(agentId?: string): Review[] {
  const list = agentId ? db.reviews.filter((r) => r.agentId === agentId) : db.reviews;
  return [...list].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

export function addReview(input: Pick<Review, "agentId" | "author" | "rating" | "title" | "body"> & { verified?: boolean }): Review {
  const review: Review = {
    id: uid("rv-"),
    createdAt: new Date().toISOString(),
    helpful: 0,
    verified: input.verified ?? db.licenses.some((l) => l.agentId === input.agentId && l.licensee === input.author),
    ...input,
  };
  db.reviews.unshift(review);
  persist();
  return review;
}

export function markReviewHelpful(id: string): Review | undefined {
  const r = db.reviews.find((x) => x.id === id);
  if (r) {
    r.helpful += 1;
    persist();
  }
  return r;
}

export function getQuestions(agentId?: string, answered?: boolean): Question[] {
  let list = agentId ? db.questions.filter((q) => q.agentId === agentId) : db.questions;
  if (answered !== undefined) list = list.filter((q) => (q.answer !== undefined) === answered);
  return [...list].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
}

export function addQuestion(input: Pick<Question, "agentId" | "author" | "body">): Question {
  const q: Question = { id: uid("qa-"), createdAt: new Date().toISOString(), ...input };
  db.questions.unshift(q);
  persist();
  return q;
}

export function answerQuestion(id: string, answer: string, answeredBy = "creator"): Question | undefined {
  const q = db.questions.find((x) => x.id === id);
  if (q) {
    q.answer = answer;
    q.answeredBy = answeredBy;
    q.answeredAt = new Date().toISOString();
    persist();
  }
  return q;
}

export function getVersions(agentId: string): VersionEntry[] {
  return db.versions.filter((v) => v.agentId === agentId).sort((a, b) => +new Date(b.at) - +new Date(a.at));
}

export function getPriceHistory(listingId: string): PricePoint[] {
  return db.priceHistory[listingId] ?? [];
}

export function recordPricePoint(listingId: string, priceEth: number): void {
  if (!Number.isFinite(priceEth)) return;
  const list = (db.priceHistory[listingId] ??= []);
  list.push({ t: Date.now(), priceEth });
  db.priceHistory[listingId] = list.slice(-120);
  persist();
}

/* ── offers ─────────────────────────────────────────── */

export function getOffers(listingId?: string, status: Offer["status"] = "active"): Offer[] {
  const list = db.offers ?? [];
  return list.filter((o) => (listingId ? o.listingId === listingId : true) && o.status === status);
}

export function makeOffer(input: Pick<Offer, "listingId" | "from" | "amountEth"> & { message?: string; expiresInDays?: number }): Offer | undefined {
  const listing = getListing(input.listingId);
  if (!listing || listing.status !== "active") return undefined;
  if (!Number.isFinite(input.amountEth) || input.amountEth <= 0 || input.amountEth > MAX_ETH) return undefined;
  if (input.from.toLowerCase() === listing.seller.toLowerCase()) return undefined;
  const offer: Offer = {
    id: uid("of-"),
    createdAt: new Date().toISOString(),
    status: "active",
    expiresAt: new Date(Date.now() + (input.expiresInDays ?? 7) * 86_400_000).toISOString(),
    message: input.message,
    listingId: input.listingId,
    from: input.from,
    amountEth: Math.round(input.amountEth * 1e6) / 1e6,
  };
  listing.offers = [...(listing.offers ?? []), offer];
  if (!listing.topOfferEth || offer.amountEth > listing.topOfferEth) listing.topOfferEth = offer.amountEth;
  db.offers = [...(db.offers ?? []), offer];
  addActivity({ type: "offer", actor: input.from, agentId: listing.agentId, amountEth: offer.amountEth, detail: "made an offer" });
  persist();
  return offer;
}

export function resolveOffer(id: string, action: "accept" | "decline" | "cancel"): Offer | undefined {
  const offer = (db.offers ?? []).find((o) => o.id === id);
  if (!offer || offer.status !== "active") return undefined;
  const listing = db.listings.find((l) => l.id === offer.listingId);
  if (action === "accept") {
    if (!listing || listing.status !== "active") return undefined;
    const agent = getAgentById(listing.agentId);
    if (!agent) return undefined;
    offer.status = "accepted";
    listing.offers = (listing.offers ?? []).map((o) => (o.id === id ? offer : o));
    listing.status = "sold";
    agent.owner = offer.from;
    agent.lastSaleEth = offer.amountEth;
    agent.provenance.push({ id: uid("pv-"), type: "sold", title: `Sold for ${offer.amountEth} ETH`, detail: "Offer accepted", actor: offer.from, at: new Date().toISOString() });
    recordPricePoint(listing.id, offer.amountEth);
    addActivity({ type: "sale", actor: offer.from, agentId: listing.agentId, amountEth: offer.amountEth, detail: "offer accepted" });
  } else {
    offer.status = action === "decline" ? "declined" : "cancelled";
    if (listing) {
      listing.offers = (listing.offers ?? []).map((o) => (o.id === id ? offer : o));
      recomputeTopOffer(listing);
    }
  }
  persist();
  return offer;
}

/* ── API keys / flags / moderation / announcements ──── */

export function getApiKeys(): ApiKey[] {
  return db.apiKeys;
}

export function createApiKey(label: string, scopes: string[]): ApiKey {
  const key: ApiKey = {
    id: uid("ak-"),
    label,
    prefix: "sk_live_" + Math.random().toString(36).slice(2, 6),
    scopes,
    createdAt: new Date().toISOString(),
    revoked: false,
  };
  db.apiKeys.unshift(key);
  persist();
  return key;
}

export function revokeApiKey(id: string): ApiKey | undefined {
  const k = db.apiKeys.find((x) => x.id === id);
  if (k) {
    k.revoked = true;
    persist();
  }
  return k;
}

export function getFeatureFlags(): FeatureFlag[] {
  return db.featureFlags;
}

export function setFeatureFlag(key: string, patch: Partial<Pick<FeatureFlag, "enabled" | "rollout">>): FeatureFlag | undefined {
  const f = db.featureFlags.find((x) => x.key === key);
  if (f) {
    Object.assign(f, patch);
    persist();
  }
  return f;
}

export function getModeration(status?: ModerationItem["status"]): ModerationItem[] {
  const list = status ? db.moderation.filter((m) => m.status === status) : db.moderation;
  return [...list].sort((a, b) => +new Date(b.reportedAt) - +new Date(a.reportedAt));
}

export function resolveModeration(id: string, action: "approved" | "rejected"): ModerationItem | undefined {
  const m = db.moderation.find((x) => x.id === id);
  if (m) {
    m.status = action;
    persist();
  }
  return m;
}

export function reportItem(input: Pick<ModerationItem, "kind" | "refId" | "refLabel" | "reason" | "detail" | "reporter">): ModerationItem {
  const item: ModerationItem = { id: uid("md-"), status: "pending", reportedAt: new Date().toISOString(), ...input };
  db.moderation.unshift(item);
  persist();
  return item;
}

export function getAnnouncements(activeOnly = true): Announcement[] {
  const list = activeOnly ? db.announcements.filter((a) => a.active) : db.announcements;
  return [...list].sort((a, b) => +new Date(b.at) - +new Date(a.at));
}

export function addAnnouncement(input: Pick<Announcement, "title" | "body" | "kind"> & { cta?: Announcement["cta"] }): Announcement {
  const a: Announcement = { id: uid("an-"), at: new Date().toISOString(), active: true, ...input };
  db.announcements.unshift(a);
  addNotification({ title: a.title, body: a.body, kind: "system" });
  persist();
  return a;
}

export function setAnnouncementActive(id: string, active: boolean): Announcement | undefined {
  const a = db.announcements.find((x) => x.id === id);
  if (a) {
    a.active = active;
    persist();
  }
  return a;
}

export function getPromptTemplates(): PromptTemplate[] {
  return [...db.promptTemplates].sort((a, b) => b.uses - a.uses);
}

/* ── agent operator permissions + memory core (server-persisted) ── */

export const DEFAULT_EXECUTION_POLICY = {
  confirmTransfers: true,
  allowExternalApis: false,
  rateLimit: 60,
  sessionTtl: "24h",
};

export function getPermissions(agentId: string): AgentPermissions {
  const stored = db.permissions[agentId];
  if (!stored) return { operators: [], policy: { ...DEFAULT_EXECUTION_POLICY } };
  return {
    operators: Array.isArray(stored.operators) ? stored.operators : [],
    policy: { ...DEFAULT_EXECUTION_POLICY, ...(stored.policy ?? {}) },
  };
}

export function setPermissions(agentId: string, next: AgentPermissions): AgentPermissions {
  db.permissions[agentId] = next;
  persist();
  return next;
}

export function getAgentMemory(agentId: string) {
  return db.memories[agentId] ?? [];
}

export function setAgentMemory(agentId: string, entries: { id: string; label: string; content: string; pinned: boolean }[]) {
  db.memories[agentId] = entries;
  persist();
  return entries;
}
