import fs from "fs";
import path from "path";
import type {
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
} from "./types";
import { DEMO_ADDRESS, SEED_VERSION, seedActivity, seedAgents, seedCollections, seedCreators, seedDeployments, seedLicenses, seedListings, seedNotifications, seedPlatforms } from "./seed";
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
import { randomBlock, randomTxHash } from "./format";
import { uid } from "./utils";
import { CONTRACTS, LICENSE_TYPE_IDS, PLATFORM } from "./catalog";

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
  demoBalanceEth: number;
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
    demoBalanceEth: 24.5,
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
              balanceEth: typeof loadedWallet.balanceEth === "number" ? loadedWallet.balanceEth : fresh.demoBalanceEth,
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
          platforms: Array.isArray(raw.platforms) ? raw.platforms : fresh.platforms,
          deployments: Array.isArray(raw.deployments) ? raw.deployments : fresh.deployments,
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
          demoBalanceEth: typeof raw.demoBalanceEth === "number" && Number.isFinite(raw.demoBalanceEth) ? raw.demoBalanceEth : 24.5,
          platformFeeBps: typeof raw.platformFeeBps === "number" && Number.isFinite(raw.platformFeeBps) ? raw.platformFeeBps : PLATFORM.feeBps,
          mintingPaused: raw.mintingPaused === true,
          auditLog: Array.isArray(raw.auditLog) ? raw.auditLog : [],
          demoGranted: raw.demoGranted === true,
          adminAddress: typeof raw.adminAddress === "string" && /^0x[0-9a-fA-F]{40}$/.test(raw.adminAddress) ? raw.adminAddress : DEMO_ADDRESS,
          permissions: raw.permissions && typeof raw.permissions === "object" ? raw.permissions : {},
          memories: raw.memories && typeof raw.memories === "object" ? raw.memories : {},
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

export function persist() {
  clearTimeout(g.__SOVEREIGN_PERSIST__);
  g.__SOVEREIGN_PERSIST__ = setTimeout(writeDbFile, 300);
}

/** Persist synchronously (used before process exit / during shutdown). */
export function persistNow() {
  clearTimeout(g.__SOVEREIGN_PERSIST__);
  writeDbFile();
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
  persist();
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

export function getPlatforms(): Platform[] {
  return db.platforms;
}

export function getPlatform(id: string): Platform | undefined {
  return db.platforms.find((p) => p.id === id);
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
  const tx = db.txs.find((t) => t.hash === hash);
  return tx ? resolveTxStatus(tx) : undefined;
}

export function getTxs(): TxRecord[] {
  return db.txs.map(resolveTxStatus);
}

/* ── tx lifecycle (simulated chain, clearly labeled) ─── */

/**
 * Status is derived from age and stable: once a tx is confirmed (or its
 * derived state was materialized by a prior poll) blockNumber/gasGwei
 * never change between calls.
 */
export function resolveTxStatus(tx: TxRecord): TxRecord {
  if (tx.status === "failed" || tx.status === "confirmed") return tx;
  const elapsed = Date.now() - tx.createdAt;
  if (elapsed < 2_800) return { ...tx, status: "pending" };
  if (elapsed < 6_400) {
    if (tx.blockNumber === undefined) tx.blockNumber = randomBlock();
    return { ...tx, status: "confirming", blockNumber: tx.blockNumber };
  }
  // Materialize the final state once so every subsequent read is identical.
  tx.status = "confirmed";
  if (tx.blockNumber === undefined) tx.blockNumber = randomBlock();
  if (tx.gasGwei === undefined) tx.gasGwei = 12 + Math.random() * 20;
  persist();
  return tx;
}

export function createTx(input: {
  kind: string;
  title: string;
  from: string;
  to?: string;
  valueEth?: number;
  chainId?: number;
  summary?: { label: string; value: string }[];
  data?: Record<string, unknown>;
}): TxRecord {
  const tx: TxRecord = {
    hash: randomTxHash(),
    kind: input.kind,
    title: input.title,
    from: input.from,
    to: input.to,
    valueEth: input.valueEth ?? 0,
    chainId: input.chainId ?? db.wallet?.chainId ?? 1,
    status: "pending",
    createdAt: Date.now(),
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

export function connectWallet(address: string, chainId: number, provider: string, simulated = true): StoredSession {
  const hadSession = db.wallet !== null;
  const session: StoredSession = {
    id: uid("ss-"),
    address,
    chainId,
    connectedAt: new Date().toISOString(),
    provider,
    simulated,
    expiresAt: Date.now() + SESSION_TTL_MS,
    balanceEth: db.demoBalanceEth,
  };
  db.wallet = session;
  // The demo portfolio is assigned to the first wallet that connects, once.
  // Re-connecting from another address must NOT steal ownership.
  const alreadySeeded =
    hadSession ||
    db.demoGranted === true ||
    db.agents.some((a) => a.owner.toLowerCase() === address.toLowerCase());
  if (!alreadySeeded) {
    db.demoGranted = true;
    // The first wallet to connect also becomes the platform administrator (once).
    db.adminAddress = address;
    const grant = ["ag-atlas", "ag-nyx", "ag-vega", "ag-kairos", "ag-echo", "ag-forge", "ag-lumen", "ag-rift", "ag-aura"];
    for (const id of grant) {
      const a = db.agents.find((x) => x.id === id);
      if (a && a.status !== "draft") a.owner = address;
    }
    for (const l of db.listings) {
      if (["ag-atlas", "ag-rift", "ag-aura", "ag-echo", "ag-lumen"].includes(l.agentId) && l.status === "active") l.seller = address;
    }
    for (const d of db.deployments) {
      if (["dp-1", "dp-2", "dp-5", "dp-6"].includes(d.id)) d.owner = address;
    }
  }
  persist();
  return session;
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

export function adjustBalance(delta: number) {
  if (!Number.isFinite(delta)) return;
  db.demoBalanceEth = Math.max(0, Math.round((db.demoBalanceEth + delta) * 1e6) / 1e6);
  if (db.wallet) db.wallet.balanceEth = db.demoBalanceEth;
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
  a.contract = CONTRACTS.identity;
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
}): Listing | undefined {
  const agent = getAgentById(input.agentId);
  if (!agent || agent.status === "draft") return undefined;
  if (!Number.isFinite(input.priceEth) || input.priceEth <= 0 || input.priceEth > MAX_ETH) return undefined;
  if (db.listings.some((l) => l.agentId === input.agentId && l.status === "active")) return undefined;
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

export function purchaseListing(id: string, buyer: string, txHash: string): { listing: Listing; agent: Agent } | undefined {
  const l = getListing(id);
  const a = l ? getAgentById(l.agentId) : undefined;
  if (!l || !a) return undefined;
  if (l.status !== "active") return undefined;
  if (l.type === "auction" && l.endsAt && new Date(l.endsAt).getTime() > Date.now()) return undefined;
  const price = l.type === "auction" ? l.topOfferEth ?? l.priceEth : l.priceEth;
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
  // The demo environment has one simulated balance for the signed-in wallet;
  // the route has already verified `buyer` is the session wallet.
  adjustBalance(-price);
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

export function deployAgent(input: { agentId: string; platformId: string; region: string; land?: string; txHash?: string }): Deployment | undefined {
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
  if (input.revenueEth) adjustBalance(input.revenueEth);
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
