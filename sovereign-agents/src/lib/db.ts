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
  TxRecord,
  VersionEntry,
  WalletSession,
} from "./types";
import { SEED_VERSION, seedActivity, seedAgents, seedCollections, seedCreators, seedDeployments, seedLicenses, seedListings, seedNotifications, seedPlatforms } from "./seed";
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

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "db.json");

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
  wallet: WalletSession | null;
  demoBalanceEth: number;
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
      const raw = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8")) as DbShape;
      if (raw.version === SEED_VERSION) return raw;
    }
  } catch {
    /* fall through to fresh seed */
  }
  return freshDb();
}

const g = globalThis as unknown as { __SOVEREIGN_DB__?: DbShape; __SOVEREIGN_PERSIST__?: NodeJS.Timeout };

export const db: DbShape = g.__SOVEREIGN_DB__ ?? (g.__SOVEREIGN_DB__ = loadDb());

export function persist() {
  if (g.__SOVEREIGN_PERSIST__) clearTimeout(g.__SOVEREIGN_PERSIST__);
  g.__SOVEREIGN_PERSIST__ = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
    } catch {
      /* non-fatal */
    }
  }, 300);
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
  return db.agents.find((a) => a.id === id || a.tokenId === id);
}

export function getCreator(id: string): Creator | undefined {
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
  const list = agentId ? db.activity.filter((a) => a.agentId === agentId) : db.activity;
  return [...list].sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, limit);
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

export function resolveTxStatus(tx: TxRecord): TxRecord {
  if (tx.status === "failed" || tx.status === "confirmed") return tx;
  const elapsed = Date.now() - tx.createdAt;
  if (elapsed < 2_800) return { ...tx, status: "pending" };
  if (elapsed < 6_400) return { ...tx, status: "confirming", blockNumber: randomBlock() };
  return { ...tx, status: "confirmed", blockNumber: tx.blockNumber ?? randomBlock(), gasGwei: 12 + Math.random() * 20 };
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
  persist();
}

export function connectWallet(address: string, chainId: number, provider: string) {
  db.wallet = { address, chainId, connectedAt: new Date().toISOString(), provider };
  // grant the freshly connected wallet a lived-in portfolio & listings
  const grant = ["ag-atlas", "ag-rift", "ag-aura", "ag-kairos", "ag-echo", "ag-forge", "ag-lumen"];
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
  persist();
}

export function disconnectWallet() {
  db.wallet = null;
  persist();
}

export function setWalletChain(chainId: number) {
  if (db.wallet) db.wallet.chainId = chainId;
  persist();
}

export function adjustBalance(delta: number) {
  db.demoBalanceEth = Math.max(0, db.demoBalanceEth + delta);
  persist();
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
    royaltyBps: input.royaltyBps ?? 500,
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

export function updateAgent(id: string, patch: Partial<Agent>): Agent | undefined {
  const a = getAgent(id);
  if (!a) return undefined;
  Object.assign(a, patch);
  persist();
  return a;
}

export function mintAgent(id: string, opts: { txHash: string; chainId: number; tokenId?: string }): Agent | undefined {
  const a = getAgent(id);
  if (!a) return undefined;
  const tokenId = opts.tokenId ?? String(Math.max(0, ...db.agents.map((x) => Number(x.tokenId ?? 0))) + 1);
  a.status = "minted";
  a.tokenId = tokenId;
  a.chainId = opts.chainId;
  a.contract = "0x7A1f3dC9b4E2a08D5c6F1b9E8d3A4c2B5e7F6a0D";
  a.mintedAt = new Date().toISOString();
  a.version = "1.0.0";
  if (db.wallet) a.owner = db.wallet.address;
  a.provenance.push({
    id: uid("pv-"),
    type: "minted",
    title: `Minted as ERC-721 #${tokenId}`,
    detail: "Sovereign Identity Contract",
    actor: db.wallet?.address,
    txHash: opts.txHash,
    at: new Date().toISOString(),
  });
  addActivity({ type: "mint", actor: a.owner, agentId: a.id, txHash: opts.txHash, detail: `ERC-721 #${tokenId}` });
  persist();
  return a;
}

export function createListing(input: { agentId: string; seller: string; type: "fixed" | "auction"; priceEth: number; txHash?: string }): Listing | undefined {
  const listing: Listing = {
    id: uid("ls-"),
    agentId: input.agentId,
    seller: input.seller,
    type: input.type,
    priceEth: input.priceEth,
    status: "active",
    createdAt: new Date().toISOString(),
    offers: [],
    endsAt: input.type === "auction" ? new Date(Date.now() + 24 * 3600_000).toISOString() : undefined,
    txHash: input.txHash,
  };
  db.listings.unshift(listing);
  const a = getAgent(input.agentId);
  addActivity({ type: "list", actor: input.seller, agentId: input.agentId, amountEth: input.priceEth, txHash: input.txHash, detail: input.type === "auction" ? "Auction opened" : "Fixed price" });
  persist();
  return listing;
}

export function cancelListing(id: string, txHash?: string): Listing | undefined {
  const l = getListing(id);
  if (!l) return undefined;
  l.status = "cancelled";
  addActivity({ type: "list", actor: l.seller, agentId: l.agentId, detail: "Listing cancelled", txHash });
  persist();
  return l;
}

export function purchaseListing(id: string, buyer: string, txHash: string): { listing: Listing; agent: Agent } | undefined {
  const l = getListing(id);
  const a = l ? getAgent(l.agentId) : undefined;
  if (!l || !a) return undefined;
  const price = l.type === "auction" ? l.topOfferEth ?? l.priceEth : l.priceEth;
  l.status = "sold";
  l.txHash = txHash;
  a.owner = buyer;
  a.lastSaleEth = price;
  a.provenance.push({ id: uid("pv-"), type: "sold", title: `Sold for ${price} ETH`, detail: l.type === "auction" ? "Auction won" : "Fixed price sale", actor: buyer, txHash, at: new Date().toISOString() });
  addActivity({ type: "sale", actor: buyer, agentId: a.id, amountEth: price, txHash, detail: l.type === "auction" ? "Auction won" : "Purchased" });
  const royalty = (price * a.royaltyBps) / 10000;
  if (royalty > 0) addNotification({ title: "Royalty settled", body: `${royalty.toFixed(3)} ETH royalty from sale of ${a.name}`, kind: "sale" });
  addNotification({ title: "Purchase confirmed", body: `${a.name} is now yours — transaction finalized on-chain`, kind: "sale" });
  if (db.wallet && buyer === db.wallet.address) adjustBalance(-price);
  persist();
  return { listing: l, agent: a };
}

export function placeOffer(listingId: string, from: string, amountEth: number, message?: string): Offer | undefined {
  const l = getListing(listingId);
  if (!l) return undefined;
  const offer: Offer = {
    id: uid("of-"),
    listingId,
    from,
    amountEth,
    expiresAt: new Date(Date.now() + 48 * 3600_000).toISOString(),
    status: "active",
    createdAt: new Date().toISOString(),
    message,
  };
  l.offers.unshift(offer);
  if (amountEth > (l.topOfferEth ?? 0)) l.topOfferEth = amountEth;
  addActivity({ type: "offer", actor: from, agentId: l.agentId, amountEth, detail: l.type === "auction" ? "Auction bid" : "Offer placed" });
  if (l.seller === db.wallet?.address) addNotification({ title: "New offer", body: `${amountEth} ETH offered for an agent you listed`, kind: "offer" });
  persist();
  return offer;
}

export function acceptOffer(offerId: string, txHash: string): { offer: Offer; listing: Listing; agent: Agent } | undefined {
  for (const l of db.listings) {
    const o = l.offers.find((x) => x.id === offerId);
    if (!o) continue;
    const a = getAgent(l.agentId);
    if (!a) return undefined;
    o.status = "accepted";
    l.status = "sold";
    l.txHash = txHash;
    a.owner = o.from;
    a.lastSaleEth = o.amountEth;
    a.provenance.push({ id: uid("pv-"), type: "sold", title: `Sold for ${o.amountEth} ETH`, detail: "Offer accepted", actor: o.from, txHash, at: new Date().toISOString() });
    addActivity({ type: "sale", actor: o.from, agentId: a.id, amountEth: o.amountEth, txHash, detail: "Offer accepted" });
    persist();
    return { offer: o, listing: l, agent: a };
  }
  return undefined;
}

export function declineOffer(offerId: string): Offer | undefined {
  for (const l of db.listings) {
    const o = l.offers.find((x) => x.id === offerId);
    if (o) {
      o.status = "declined";
      persist();
      return o;
    }
  }
  return undefined;
}

export function transferAgent(agentId: string, to: string, txHash: string): Agent | undefined {
  const a = getAgent(agentId);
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
  const a = getAgent(input.agentId);
  if (!platform || !a) return undefined;
  const deployment: Deployment = {
    id: uid("dp-"),
    agentId: a.id,
    platformId: platform.id,
    owner: db.wallet?.address ?? a.owner,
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
  a.provenance.push({ id: uid("pv-"), type: "deployed", title: `Deployed to ${platform.name}`, detail: `${input.region}${input.land ? " · " + input.land : ""}`, actor: db.wallet?.address, txHash: input.txHash, at: new Date().toISOString() });
  addActivity({ type: "deploy", actor: deployment.owner, agentId: a.id, detail: `${platform.name} · ${input.region}`, txHash: input.txHash });
  addNotification({ title: "Deployment live", body: `${a.name} is now live on ${platform.name} · ${input.region}`, kind: "deploy" });
  persist();
  return deployment;
}

export function syncDeployment(id: string): Deployment | undefined {
  const d = getDeployment(id);
  if (!d) return undefined;
  d.syncStatus = "syncing";
  d.lastSyncAt = new Date().toISOString();
  persist();
  setTimeout(() => {
    d.syncStatus = "synced";
    d.checks = d.checks.map((c) => ({ ...c, state: "pass" as const }));
    persist();
  }, 1400);
  return d;
}

export function pauseDeployment(id: string): Deployment | undefined {
  const d = getDeployment(id);
  if (!d) return undefined;
  d.status = d.status === "paused" ? "live" : "paused";
  persist();
  return d;
}

export function retireDeployment(id: string): Deployment | undefined {
  const d = getDeployment(id);
  if (!d) return undefined;
  d.status = "retired";
  persist();
  return d;
}

export function issueLicense(input: { agentId: string; licensee: string; type: License["type"]; scope: string; revenueEth?: number }): License | undefined {
  const a = getAgent(input.agentId);
  if (!a) return undefined;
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
  a.provenance.push({ id: uid("pv-"), type: "licensed", title: `License issued · ${input.type}`, detail: input.scope, actor: db.wallet?.address, at: new Date().toISOString() });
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
    floors: Math.round(Math.min(...db.collections.map((c) => c.floorEth)) * 100) / 100,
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
  const agents = db.agents.filter((a) => a.owner === address && a.status !== "draft");
  const listings = db.listings.filter((l) => l.seller === address && l.status === "active");
  const licenses = db.licenses.filter((l) => agents.some((a) => a.id === l.agentId));
  const deployments = db.deployments.filter((d) => d.owner === address);
  const holdingsValue = agents.reduce((s, a) => s + (a.lastSaleEth ?? 1), 0);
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
  const list = (db.priceHistory[listingId] ??= []);
  list.push({ t: Date.now(), priceEth });
  db.priceHistory[listingId] = list.slice(-120);
  persist();
}

/* ── offers ─────────────────────────────────────────── */

export function getOffers(listingId?: string, status: Offer["status"] = "active"): Offer[] {
  let list = listingId ? db.offers ?? [] : db.offers ?? [];
  if (!Array.isArray(list)) return [];
  return list.filter((o) => (listingId ? o.listingId === listingId : true) && o.status === status);
}

export function makeOffer(input: Pick<Offer, "listingId" | "from" | "amountEth"> & { message?: string; expiresInDays?: number }): Offer {
  const offer: Offer = {
    id: uid("of-"),
    createdAt: new Date().toISOString(),
    status: "active",
    expiresAt: new Date(Date.now() + (input.expiresInDays ?? 7) * 86_400_000).toISOString(),
    message: input.message,
    listingId: input.listingId,
    from: input.from,
    amountEth: input.amountEth,
  };
  const listing = db.listings.find((l) => l.id === input.listingId);
  if (listing) {
    listing.offers = [...(listing.offers ?? []), offer];
    if (!listing.topOfferEth || offer.amountEth > listing.topOfferEth) listing.topOfferEth = offer.amountEth;
  }
  db.offers = [...(db.offers ?? []), offer];
  addActivity({ type: "offer", actor: input.from, agentId: listing?.agentId, amountEth: input.amountEth, detail: "made an offer" });
  persist();
  return offer;
}

export function resolveOffer(id: string, action: "accept" | "decline" | "cancel"): Offer | undefined {
  const offer = (db.offers ?? []).find((o) => o.id === id);
  if (!offer || offer.status !== "active") return undefined;
  offer.status = action === "accept" ? "accepted" : action === "decline" ? "declined" : "cancelled";
  const listing = db.listings.find((l) => l.id === offer.listingId);
  if (listing) {
    listing.offers = (listing.offers ?? []).map((o) => (o.id === id ? offer : o));
    if (action === "accept") {
      listing.status = "sold";
      recordPricePoint(listing.id, offer.amountEth);
      addActivity({ type: "sale", actor: offer.from, agentId: listing.agentId, amountEth: offer.amountEth, detail: "offer accepted" });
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
