/**
 * Migration from a legacy V1 identity deployment to the V2 suite.
 *
 * Deploying V2 creates a new set of contracts (the V1 contracts are immutable
 * and stay untouched). This module:
 *  1. detects the legacy V1 identity on-chain,
 *  2. deploys the full V2 suite (identity, marketplace, auction, ...),
 *  3. preserves the V1 addresses as `legacyDeployments`,
 *  4. cancels stale V1 marketplace listings and opens a claim record for every
 *     existing agent so its owner can mint the V2 replacement token for the
 *     same agent identity (server-signed migration voucher).
 *
 * Legacy V1 tokens are never burned or rewritten; the claim replaces the
 * agent's active contract/token reference and records the legacy token inside
 * the append-only claim record.
 */
import crypto from "crypto";
import { keccak256, toBytes } from "viem";
import { db, persist, addAudit } from "@/lib/db";
import type { ChainDeployment } from "@/lib/db";
import type { MigrationClaim, MintVoucher, LegacyChainDeployment } from "@/lib/types";
import {
  deploySuite,
  detectIdentityVersion,
  getDeployerAccount,
  getDeployment,
  setDeployment,
} from "./server";
import {
  TIER_INDEX,
  GenesisError,
  currentChainIdentity,
  resolveGenesis,
  signMintVoucher,
  voucherSignerPrivateKey,
} from "@/lib/genesis-protocol";
import { privateKeyToAccount } from "viem/accounts";

function now() {
  return new Date().toISOString();
}

export class MigrationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export interface MigrationResult {
  migrated: boolean;
  alreadyV2: boolean;
  fromIdentity: string | null;
  toIdentity: string | null;
  legacyAgents: number;
  claims: MigrationClaim[];
  cancelledListings: number;
  deployment: ChainDeployment;
}

/**
 * Deploy the V2 suite on the existing chain and cut the app over to it.
 * Idempotent: calling it when the active identity is already V2 is a no-op.
 */
export async function migrateToV2Suite(input: { actor: string }): Promise<MigrationResult> {
  const current = getDeployment() ?? db.chain;
  if (!current) throw new MigrationError("No chain deployment is configured", 409);
  const currentVersion = current.identityVersion ?? (await detectIdentityVersion(current.contracts.identity));
  if (currentVersion === 2) {
    return {
      migrated: false,
      alreadyV2: true,
      fromIdentity: null,
      toIdentity: current.contracts.identity,
      legacyAgents: 0,
      claims: (db.migrationClaims ?? []).filter((c) => c.chainId === current.chainId),
      cancelledListings: 0,
      deployment: current,
    };
  }

  const deployer = getDeployerAccount();
  if (!deployer) throw new MigrationError("DEPLOYER_PRIVATE_KEY is not configured; cannot deploy the V2 suite", 409);

  const fresh = await deploySuite(deployer);
  const legacy: LegacyChainDeployment = {
    identity: current.contracts.identity,
    assets: current.contracts.assets,
    marketplace: current.contracts.marketplace,
    auction: current.contracts.auction,
    license: current.contracts.license,
    delegation: current.contracts.delegation,
    fees: current.contracts.fees,
    deployedAt: current.deployedAt,
    identityVersion: 1,
    replacedAt: now(),
    replacedBy: input.actor,
  };

  const legacyIdentity = current.contracts.identity.toLowerCase();
  const legacyAgents = db.agents.filter(
    (a) =>
      a.status !== "draft" &&
      a.chainId === current.chainId &&
      (!a.contract || a.contract.toLowerCase() === legacyIdentity)
  );

  db.migrationClaims ??= [];
  const claims: MigrationClaim[] = [];
  for (const agent of legacyAgents) {
    if (db.migrationClaims.some((c) => c.agentId === agent.id && c.chainId === current.chainId && c.status !== "cancelled")) continue;
    const claim: MigrationClaim = {
      id: `mcl-${crypto.randomBytes(5).toString("hex")}`,
      agentId: agent.id,
      agentName: agent.name,
      chainId: current.chainId,
      legacyContract: agent.contract ?? current.contracts.identity,
      legacyTokenId: agent.tokenId ?? "",
      newContract: fresh.contracts.identity,
      owner: agent.owner,
      status: "pending",
      voucher: null,
      voucherSignature: null,
      txHash: null,
      newTokenId: null,
      createdAt: now(),
      updatedAt: now(),
    };
    db.migrationClaims.unshift(claim);
    claims.push(claim);
  }

  // V1 marketplace orders cannot settle on the new marketplace contract.
  let cancelledListings = 0;
  for (const listing of db.listings) {
    if (listing.status !== "active") continue;
    if (!legacyAgents.some((a) => a.id === listing.agentId)) continue;
    listing.status = "cancelled";
    cancelledListings++;
  }

  const migrated: ChainDeployment = {
    ...fresh,
    identityVersion: 2,
    voucherSigner: fresh.voucherSigner,
    legacyDeployments: [...(current.legacyDeployments ?? []), legacy],
    migration: {
      migratedAt: now(),
      migratedBy: input.actor,
      fromIdentity: current.contracts.identity,
      toIdentity: fresh.contracts.identity,
      legacyAgents: legacyAgents.length,
      pendingClaims: claims.length,
    },
    // A migrated live chain is not a fresh devnet fixture: do not re-bootstrap.
    bootstrapped: true,
  };
  setDeployment(migrated);
  addAudit({
    actor: input.actor,
    action: "Chain migrated to V2 identity suite",
    target: `${current.contracts.identity} → ${fresh.contracts.identity} (${legacyAgents.length} agents, ${claims.length} claims)`,
    category: "contracts",
    severity: "critical",
  });
  persist();

  return {
    migrated: true,
    alreadyV2: false,
    fromIdentity: current.contracts.identity,
    toIdentity: fresh.contracts.identity,
    legacyAgents: legacyAgents.length,
    claims,
    cancelledListings,
    deployment: migrated,
  };
}

/* ─────────────────────────── migration claims ─────────────────────────── */

export function getMigrationClaim(agentId: string): MigrationClaim | undefined {
  return (db.migrationClaims ?? []).find((c) => c.agentId === agentId && c.status !== "cancelled");
}

export function listMigrationClaims(agentId?: string): MigrationClaim[] {
  const list = agentId ? (db.migrationClaims ?? []).filter((c) => c.agentId === agentId) : db.migrationClaims ?? [];
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function isLegacyAgent(agent: { status: string; contract?: string; chainId?: number; tokenId?: string }, current: ChainDeployment): boolean {
  if (agent.status === "draft") return false;
  if (agent.chainId !== current.chainId) return false;
  if (agent.contract?.toLowerCase() === current.contracts.identity.toLowerCase()) return false;
  // A claim record or a different deployed identity (legacy V1) qualifies.
  return !!agent.tokenId || !!agent.contract;
}

/**
 * Owner prepares a migration claim voucher for a legacy V1 token. The owner
 * must submit the voucher themselves (AgentIdentityNFTV2 enforces
 * recipient == msg.sender). Repeated calls return the same reservation/renewed
 * voucher until consumed.
 */
export async function prepareMigrationClaim(agentId: string, actor: string): Promise<{
  claim: MigrationClaim;
  voucher: MintVoucher;
  voucherSignature: string;
  typedData: { domain: Record<string, unknown>; types: Record<string, unknown>; primaryType: string; message: Record<string, unknown> };
  metadataURI: string;
  reused: boolean;
}> {
  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) throw new MigrationError("Agent not found", 404);
  const current = getDeployment() ?? db.chain;
  if (!current) throw new MigrationError("No chain deployment is configured", 409);
  const version = current.identityVersion ?? (await detectIdentityVersion(current.contracts.identity));
  if (version !== 2) {
    throw new MigrationError("The active identity contract is legacy V1. An administrator must migrate to the V2 suite first.", 409);
  }
  if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
    throw new MigrationError("Only the current owner can claim the V2 replacement token", 403);
  }
  let claim = getMigrationClaim(agentId);
  if (claim?.status === "claimed") throw new MigrationError("This agent has already been migrated to V2", 409);
  if (!claim) {
    if (!isLegacyAgent(agent, current)) throw new MigrationError("This agent is not a legacy V1 token that needs migration", 409);
    claim = {
      id: `mcl-${crypto.randomBytes(5).toString("hex")}`,
      agentId: agent.id,
      agentName: agent.name,
      chainId: current.chainId,
      legacyContract: agent.contract ?? current.legacyDeployments?.[0]?.identity ?? "",
      legacyTokenId: agent.tokenId ?? "",
      newContract: current.contracts.identity,
      owner: agent.owner,
      status: "pending",
      voucher: null,
      voucherSignature: null,
      txHash: null,
      newTokenId: null,
      createdAt: now(),
      updatedAt: now(),
    };
    db.migrationClaims ??= [];
    db.migrationClaims.unshift(claim);
  }
  if (agent.contract?.toLowerCase() === current.contracts.identity.toLowerCase() && claim.status !== "pending") {
    throw new MigrationError("This agent is already using the V2 identity contract", 409);
  }
  // The owner may have changed on the legacy token since the claim was opened.
  if (claim.owner.toLowerCase() !== agent.owner.toLowerCase()) claim.owner = agent.owner;

  const signatureNow = Math.floor(Date.now() / 1000);
  if (claim.voucher && claim.voucherSignature && Number(claim.voucher.deadline) > signatureNow + 60 && claim.newContract.toLowerCase() === current.contracts.identity.toLowerCase()) {
    return buildClaimResult(claim, claim.voucher, claim.voucherSignature, true);
  }

  const chain = currentChainIdentity();
  const resolvedTier = resolveGenesis(agent).tier;
  // One shared migration collection per legacy contract keeps editions unique.
  const collectionHash = keccak256(toBytes(`migration:${current.chainId}:${claim.legacyContract.toLowerCase()}`));
  const existingSameCollection = (db.migrationClaims ?? []).filter(
    (c) => c.id !== claim!.id && c.chainId === current.chainId && c.legacyContract.toLowerCase() === claim!.legacyContract.toLowerCase() && c.status !== "cancelled" && c.voucher
  );
  const maxEdition = existingSameCollection.reduce((m, c) => Math.max(m, Number(c.voucher?.edition) || 0), 0);
  const edition = claim.voucher?.edition && Number(claim.voucher.edition) > maxEdition ? claim.voucher.edition : maxEdition + 1;
  const nonce = BigInt(keccak256(toBytes(`sovereign-migration-claim:${claim.id}:${agent.id}`))).toString();
  const voucher: MintVoucher = {
    recipient: agent.owner,
    agentIdHash: keccak256(toBytes(agent.id)),
    collectionIdHash: collectionHash,
    tier: TIER_INDEX[resolvedTier.id],
    edition,
    supplyCap: 0,
    collectionSupplyCap: 0,
    deadline: String(signatureNow + 1800),
    nonce,
    chainId: chain.chainId,
    verifyingContract: chain.contractAddress,
  };
  const signature = await signMintVoucher(voucher);
  claim.voucher = voucher;
  claim.voucherSignature = signature;
  claim.owner = agent.owner;
  claim.newContract = current.contracts.identity;
  claim.updatedAt = now();
  persist();
  // Sanity: the voucher signer must be the configured key.
  void privateKeyToAccount(voucherSignerPrivateKey());
  return buildClaimResult(claim, voucher, signature, false);
}

function buildClaimResult(claim: MigrationClaim, voucher: MintVoucher, signature: string, reused: boolean) {
  return {
    claim,
    voucher,
    voucherSignature: signature,
    typedData: {
      domain: { name: "SovereignAgentIdentity", version: "2", chainId: voucher.chainId, verifyingContract: voucher.verifyingContract },
      types: {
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
      },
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
    metadataURI: `${process.env.NEXT_PUBLIC_SITE_URL || "https://agents.aiazimara.com"}/api/agents/${claim.agentId}/metadata`,
    reused,
  };
}

export interface ConfirmMigrationClaimInput {
  agentId: string;
  actor: string;
  txHash: string;
  chainId: number;
  tokenId: string;
  contractAddress: string;
  metadataURI: string;
  blockNumber?: number;
}

/** Apply a verified on-chain migration mint to the claim and agent record. */
export function confirmMigrationClaim(input: ConfirmMigrationClaimInput): { claim: MigrationClaim; agentId: string; tokenId: string; contract: string } {
  const claim = getMigrationClaim(input.agentId);
  if (!claim) throw new MigrationError("No pending migration claim for this agent", 409);
  if (claim.status === "claimed") throw new MigrationError("Migration claim already consumed", 409);
  const agent = db.agents.find((a) => a.id === input.agentId);
  if (!agent) throw new MigrationError("Agent not found", 404);
  if (agent.owner.toLowerCase() !== input.actor.toLowerCase() || claim.owner.toLowerCase() !== input.actor.toLowerCase()) {
    throw new MigrationError("Migration claim recipient mismatch", 403);
  }
  if (!claim.voucher) throw new MigrationError("Migration claim has no prepared voucher", 409);
  if (input.contractAddress.toLowerCase() !== claim.voucher.verifyingContract.toLowerCase()) {
    throw new MigrationError("Migration transaction targeted the wrong identity contract", 409);
  }
  if (input.chainId !== claim.voucher.chainId) throw new MigrationError("Migration transaction chain mismatch", 409);

  const legacyContract = agent.contract ?? claim.legacyContract;
  const legacyTokenId = agent.tokenId ?? claim.legacyTokenId;
  agent.contract = input.contractAddress;
  agent.tokenId = input.tokenId;
  agent.chainId = input.chainId;
  if (agent.status === "draft") agent.status = "minted";
  agent.provenance.push({
    id: `pv-${crypto.randomBytes(5).toString("hex")}`,
    type: "migrated",
    title: `Identity migrated to V2 #${input.tokenId}`,
    detail: `Legacy token ${legacyContract} #${legacyTokenId} → V2 ${input.contractAddress}`,
    actor: input.actor,
    txHash: input.txHash,
    at: now(),
  });
  claim.status = "claimed";
  claim.txHash = input.txHash;
  claim.newTokenId = input.tokenId;
  claim.newContract = input.contractAddress;
  claim.updatedAt = now();
  claim.claimedAt = now();
  db.activity.unshift({
    id: `ac-${crypto.randomBytes(5).toString("hex")}`,
    type: "update",
    actor: input.actor,
    agentId: agent.id,
    txHash: input.txHash,
    at: now(),
    detail: `Migrated to V2 identity #${input.tokenId}`,
  });
  db.activity = db.activity.slice(0, 400);
  addAudit({ actor: input.actor, action: "V1 agent identity migrated to V2", target: `${agent.name}: ${legacyContract}#${legacyTokenId} → ${input.contractAddress}#${input.tokenId}`, category: "contracts", severity: "info" });
  persist();
  return { claim, agentId: agent.id, tokenId: input.tokenId, contract: input.contractAddress };
}

/** Count how many legacy agents still have a pending claim on the active chain. */
export function pendingMigrationSummary(chainId?: number) {
  const claims = (db.migrationClaims ?? []).filter((c) => (chainId === undefined ? true : c.chainId === chainId));
  return {
    total: claims.length,
    pending: claims.filter((c) => c.status === "pending").length,
    claimed: claims.filter((c) => c.status === "claimed").length,
  };
}
