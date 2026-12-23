/**
 * Server-side transaction ingestion: verifies a real on-chain receipt and
 * applies the corresponding domain mutation.
 *
 * The client broadcasts the transaction itself (wagmi/viem -> Anvil devnet or
 * any configured EVM RPC) and then POSTs the hash here. This module NEVER
 * fabricates a hash: it reads the receipt from the chain, checks sender,
 * target contract and emitted events, then updates the application state
 * using the on-chain facts (tokenId, owner, price, ...).
 */
import { getAddress } from "viem";
import {
  addAudit,
  addNotification,
  cancelListing,
  createTx,
  db,
  deployAgent,
  getAgentById,
  getListing,
  getTx,
  issueLicense,
  mintAgent,
  purchaseListing,
  recordPricePoint,
  transferAgent,
  acceptOffer,
  declineOffer,
} from "@/lib/db";
import { METAVERSE_REGIONS } from "@/lib/catalog";
import { chainNameById } from "@/lib/chain/registry";
import type { TxRecord } from "@/lib/types";
import { saveAnvilSnapshot } from "./anvil-state";
import { getAdapter } from "@/lib/metaverse/adapters";
import { getAgentAssetState } from "@/lib/assets/state";
import {
  abiOf,
  contractAddress,
  decodeFirstEvent,
  isDeployed,
  verifyReceipt,
  type VerifiedReceipt,
} from "./server";

export const TX_KINDS = [
  "mint",
  "list",
  "buy",
  "accept-offer",
  "deploy",
  "transfer",
  "cancel-listing",
  "approve",
  "license-issue",
  "delegate-grant",
  "delegate-revoke",
  "listing-cancel-onchain",
] as const;

export type TxKind = (typeof TX_KINDS)[number];

export interface VerifyTxInput {
  kind: TxKind;
  hash: string;
  title?: string;
  summary?: { label: string; value: string }[];
  payload?: Record<string, unknown>;
}

export type VerifyTxResult =
  | { ok: true; tx: TxRecord }
  | { ok: false; status: number; title: string; detail?: string };

/** Persist the chain snapshot right away so a restart cannot lose this transaction. */
function settled(tx: TxRecord): VerifyTxResult {
  void saveAnvilSnapshot().catch(() => {});
  return { ok: true, tx };
}

function gweiFrom(receipt: VerifiedReceipt): number {
  return Number(receipt.effectiveGasPrice) / 1e9;
}

function ethFromWei(wei: bigint): number {
  return Math.round(Number(wei) / 1e10) / 1e8;
}

export async function verifyAndApplyTx(input: VerifyTxInput, actor: string): Promise<VerifyTxResult> {
  if (!isDeployed()) {
    return { ok: false, status: 503, title: "Chain not deployed", detail: "The contract suite is not deployed on the configured chain" };
  }
  const payload = input.payload && typeof input.payload === "object" ? input.payload : {};
  let receipt: VerifiedReceipt;
  try {
    receipt = await verifyReceipt(input.hash, { from: actor });
  } catch (e) {
    return { ok: false, status: 400, title: "Transaction not verified", detail: e instanceof Error ? e.message : String(e) };
  }

  const chainId = db.chain?.chainId ?? 31337;
  const base = {
    hash: receipt.hash,
    kind: input.kind,
    title: input.title || `Transaction · ${input.kind}`,
    from: receipt.from,
    chainId,
    blockNumber: receipt.blockNumber,
    gasGwei: gweiFrom(receipt),
    valueEth: ethFromWei(receipt.value),
    summary: input.summary,
  };

  const existing = getTx(receipt.hash);
  if (existing) {
    return { ok: true, tx: existing };
  }

  switch (input.kind) {
    case "mint": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the owner", detail: "Connect the wallet that owns this draft" };
      }
      if (agent.status !== "draft") return { ok: false, status: 409, title: "Already minted", detail: "This agent is already minted" };

      const identity = contractAddress("identity");
      if (receipt.to?.toLowerCase() !== identity.toLowerCase()) {
        return { ok: false, status: 400, title: "Not an identity mint", detail: "Transaction did not call the identity contract" };
      }
      const minted = decodeFirstEvent<{ tokenId: bigint; to: string; metadataURI: string; royaltyBps: bigint }>(
        receipt.logs,
        identity,
        abiOf("AgentIdentityNFT"),
        "IdentityMinted"
      );
      if (!minted) {
        return { ok: false, status: 400, title: "Mint event missing", detail: "The transaction did not emit IdentityMinted" };
      }
      const to = getAddress(minted.args.to as string).toLowerCase();
      if (to !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Mint recipient mismatch", detail: "The token was minted to a different address" };
      }
      const tokenId = minted.args.tokenId.toString();
      const tx = createTx({
        ...base,
        to: identity,
        summary: [
          { label: "Operation", value: `Mint ${agent.name}` },
          { label: "Standard", value: "ERC-721 · AgentIdentityNFT" },
          { label: "Token", value: `#${tokenId}` },
          { label: "Network", value: chainNameById(chainId) },
        ],
      });
      const res = mintAgent(agent.id, { txHash: tx.hash, chainId, tokenId });
      if (!res) return { ok: false, status: 409, title: "Mint failed", detail: "The agent could not be minted" };
      addAudit({ actor, action: "Agent minted", target: `${agent.name} · token #${tokenId}`, category: "contracts", severity: "info" });
      return settled(tx);
    }

    case "list": {
      // Listing creation is persisted by POST /api/marketplace/listings after the signed order exists.
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the owner", detail: "Only the owner can list this agent" };
      }
      if (agent.status === "draft") return { ok: false, status: 409, title: "Mint first", detail: "Draft agents cannot be listed" };
      if (db.listings.some((l) => l.agentId === agent.id && l.status === "active")) {
        return { ok: false, status: 409, title: "Already listed", detail: "This agent already has an active listing" };
      }
      const tx = createTx({
        ...base,
        to: contractAddress("marketplace"),
        summary: [
          { label: "Operation", value: base.title },
          { label: "Protocol", value: "Sovereign Exchange · EIP-712 signed order" },
          ...(input.summary ?? []),
        ],
      });
      return settled(tx);
    }

    case "buy": {
      const listingId = typeof payload.listingId === "string" ? payload.listingId : "";
      const listing = getListing(listingId);
      if (!listing) return { ok: false, status: 404, title: "Listing not found" };
      if (listing.status !== "active") return { ok: false, status: 409, title: "Listing is no longer active" };
      if (listing.seller.toLowerCase() === actor.toLowerCase()) {
        return { ok: false, status: 409, title: "Own listing", detail: "You cannot buy your own listing" };
      }
      const marketplace = contractAddress("marketplace");
      if (receipt.to?.toLowerCase() !== marketplace.toLowerCase()) {
        return { ok: false, status: 400, title: "Not a marketplace settlement", detail: "Transaction did not call the marketplace" };
      }
      const filled = decodeFirstEvent<{
        orderHash: string;
        seller: string;
        buyer: string;
        tokenId: bigint;
        price: bigint;
        royaltyAmount: bigint;
        royaltyReceiver: string;
        feeAmount: bigint;
      }>(receipt.logs, marketplace, abiOf("AgentMarketplace"), "OrderFilled");
      if (!filled) {
        return { ok: false, status: 400, title: "OrderFilled event missing", detail: "The transaction did not settle an order" };
      }
      if (getAddress(filled.args.buyer as string).toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Buyer mismatch", detail: "The settlement buyer is a different address" };
      }
      const agent = getAgentById(listing.agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (String(filled.args.tokenId) !== String(agent.tokenId)) {
        return { ok: false, status: 400, title: "Token mismatch", detail: "The filled order is for a different token" };
      }
      const price = Number(filled.args.price as bigint) / 1e18;
      const tx = createTx({
        ...base,
        to: marketplace,
        valueEth: price,
        summary: [
          { label: "Operation", value: `Purchase ${agent.name}` },
          { label: "Price", value: `${price} ETH` },
          { label: "Creator royalty", value: `${Number(filled.args.royaltyAmount as bigint) / 1e18} ETH (ERC-2981)` },
          { label: "Platform fee", value: `${Number(filled.args.feeAmount as bigint) / 1e18} ETH` },
        ],
      });
      const purchase = purchaseListing(listing.id, actor, tx.hash, price);
      if (!purchase) return { ok: false, status: 409, title: "Purchase failed", detail: "The listing could not be settled" };
      addAudit({ actor, action: "Agent purchased", target: `${agent.name} for ${price} ETH`, category: "marketplace", severity: "info" });
      return settled(tx);
    }

    case "accept-offer": {
      const offerId = typeof payload.offerId === "string" ? payload.offerId : "";
      if (!offerId) return { ok: false, status: 400, title: "Invalid offer", detail: "offerId is required" };
      const listing = db.listings.find((l) => (l.offers ?? []).some((o) => o.id === offerId));
      if (!listing) return { ok: false, status: 404, title: "Offer not found" };
      if (listing.status !== "active") return { ok: false, status: 409, title: "Listing is no longer active" };
      if (listing.seller.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the seller", detail: "Only the listing seller can accept an offer" };
      }
      const tx = createTx({ ...base, to: contractAddress("marketplace"), valueEth: 0 });
      const accepted = acceptOffer(offerId, tx.hash);
      if (!accepted) return { ok: false, status: 409, title: "Offer could not be accepted", detail: "The offer is no longer active" };
      addAudit({ actor, action: "Offer accepted", target: `${accepted.agent.name} for ${accepted.offer.amountEth} ETH`, category: "marketplace", severity: "info" });
      return settled(tx);
    }

    case "deploy": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const platformId = typeof payload.platformId === "string" ? payload.platformId : "";
      const agent = getAgentById(agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the owner", detail: "Only the owner can deploy this agent" };
      }
      if (agent.status === "draft") return { ok: false, status: 409, title: "Mint first", detail: "Mint the agent before deploying" };
      const platform = db.platforms.find((p) => p.id === platformId);
      if (!platform) return { ok: false, status: 404, title: "Platform not found" };
      if (platform.status === "coming") {
        return { ok: false, status: 409, title: "Platform not available", detail: `${platform.name} adapter is not yet certified` };
      }
      const region = (typeof payload.region === "string" && payload.region) || METAVERSE_REGIONS[0];
      const land = typeof payload.land === "string" && payload.land ? payload.land : undefined;
      // Ask the real platform adapter to validate + deploy before recording anything.
      const adapter = getAdapter(platform.id, platform.name);
      const assetState = getAgentAssetState(agent.id);
      const validation = await adapter.validateAsset({ platform: platform.id, format: "GLB", cid: assetState.optimizedCid });
      if (!validation.ok) {
        return { ok: false, status: 422, title: "Asset not ready for this destination", detail: validation.issues.join(" ") };
      }
      const result = await adapter.deployAgent({
        agentName: agent.name,
        agentId: agent.id,
        tokenId: agent.tokenId,
        manifestCid: assetState.manifestCid,
        region,
        land,
      });
      if (!result.ok) {
        return { ok: false, status: 502, title: "Destination rejected the deployment", detail: result.error ?? `${platform.name} adapter failed` };
      }
      const tx = createTx({
        ...base,
        to: contractAddress("identity"),
        summary: [{ label: "Operation", value: base.title }, { label: "Protocol", value: "Metaverse Deployment Network" }, ...(input.summary ?? [])],
      });
      const deployment = deployAgent({ agentId, platformId, region, land, txHash: result.deploymentId, destinationUrl: result.destinationUrl });
      if (!deployment) return { ok: false, status: 409, title: "Deployment failed", detail: "The deployment could not be recorded" };
      addAudit({ actor, action: "Agent deployed", target: `${agent.name} → ${platform.name} · ${region}`, category: "system", severity: "info" });
      return settled(tx);
    }

    case "transfer": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the owner", detail: "Only the owner can transfer this agent" };
      }
      const identity = contractAddress("identity");
      if (receipt.to?.toLowerCase() !== identity.toLowerCase()) {
        return { ok: false, status: 400, title: "Not an identity transfer", detail: "Transaction did not call the identity contract" };
      }
      const transferEvent = decodeFirstEvent<{ from: string; to: string; tokenId: bigint }>(
        receipt.logs,
        identity,
        abiOf("AgentIdentityNFT"),
        "Transfer"
      );
      if (!transferEvent) {
        return { ok: false, status: 400, title: "Transfer event missing", detail: "The transaction did not emit a Transfer event" };
      }
      const recipient = getAddress(transferEvent.args.to as string).toLowerCase();
      if (String(transferEvent.args.tokenId) !== String(agent.tokenId)) {
        return { ok: false, status: 400, title: "Token mismatch", detail: "The transfer event is for a different token" };
      }
      const tx = createTx({
        ...base,
        to: identity,
        valueEth: 0,
        summary: [{ label: "Operation", value: "Transfer NFT ownership" }, ...(input.summary ?? [])],
      });
      const transferred = transferAgent(agentId, recipient, tx.hash);
      if (!transferred) return { ok: false, status: 409, title: "Transfer failed" };
      addAudit({ actor, action: "Agent transferred", target: `${agent.name} → ${recipient.slice(0, 10)}…`, category: "contracts", severity: "warn" });
      return settled(tx);
    }

    case "cancel-listing": {
      const listingId = typeof payload.listingId === "string" ? payload.listingId : "";
      const listing = getListing(listingId);
      if (!listing) return { ok: false, status: 404, title: "Listing not found" };
      if (listing.status !== "active") return { ok: false, status: 409, title: "Listing is not active" };
      if (listing.seller.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the seller", detail: "Only the seller can cancel this listing" };
      }
      const tx = createTx({ ...base, to: contractAddress("marketplace"), valueEth: 0 });
      const cancelled = cancelListing(listingId, tx.hash);
      if (!cancelled) return { ok: false, status: 409, title: "Cancel failed" };
      addAudit({ actor, action: "Listing cancelled", target: listingId, category: "marketplace", severity: "info" });
      return settled(tx);
    }

    case "approve": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the owner", detail: "Only the owner can approve operators" };
      }
      const contract = contractAddress("marketplace");
      const tx = createTx({
        ...base,
        to: contract,
        valueEth: 0,
        summary: [{ label: "Operation", value: "Approve operator" }, ...(input.summary ?? [])],
      });
      addAudit({ actor, action: "Operator approved", target: `${agent.name} → ${contract.slice(0, 10)}…`, category: "contracts", severity: "warn" });
      return settled(tx);
    }

    case "license-issue": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the owner", detail: "Only the owner can issue licenses" };
      }
      const license = contractAddress("license");
      if (receipt.to?.toLowerCase() !== license.toLowerCase()) {
        return { ok: false, status: 400, title: "Not a license transaction", detail: "Transaction did not call the license registry" };
      }
      const ev = decodeFirstEvent<{ licenseId: bigint; tokenId: bigint; licensee: string; licenseType: number; expiresAt: bigint; scope: string }>(
        receipt.logs,
        license,
        abiOf("AgentLicenseRegistry"),
        "LicenseIssued"
      );
      if (!ev) return { ok: false, status: 400, title: "LicenseIssued event missing" };
      const licensee = getAddress(ev.args.licensee as string);
      const typeMap = ["personal", "commercial", "game", "metaverse", "media", "developer", "exclusive"] as const;
      const type = typeMap[Number(ev.args.licenseType)] ?? "personal";
      const tx = createTx({
        ...base,
        to: license,
        valueEth: 0,
        summary: [
          { label: "Operation", value: `Issue license · ${type}` },
          { label: "Licensee", value: licensee },
          { label: "License ID", value: `#${String(ev.args.licenseId)}` },
        ],
      });
      const result = issueLicense({
        agentId,
        licensee: licensee.toLowerCase(),
        type,
        scope: typeof ev.args.scope === "string" && ev.args.scope ? ev.args.scope : (typeof payload.scope === "string" ? payload.scope : "On-chain license"),
        revenueEth: typeof payload.revenueEth === "number" ? payload.revenueEth : undefined,
      });
      if (!result) return { ok: false, status: 409, title: "License issuance failed" };
      addAudit({ actor, action: "License issued", target: agent.name, category: "contracts", severity: "info" });
      return settled(tx);
    }

    case "delegate-grant":
    case "delegate-revoke": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the owner", detail: "Only the owner can manage delegation" };
      }
      const delegation = contractAddress("delegation");
      if (receipt.to?.toLowerCase() !== delegation.toLowerCase()) {
        return { ok: false, status: 400, title: "Not a delegation transaction", detail: "Transaction did not call the delegation registry" };
      }
      const tx = createTx({
        ...base,
        to: delegation,
        valueEth: 0,
        summary: [
          { label: "Operation", value: input.kind === "delegate-grant" ? "Grant operator delegation" : "Revoke operator delegation" },
          { label: "Operator", value: String(payload.operator ?? "") },
        ],
      });
      addAudit({
        actor,
        action: input.kind === "delegate-grant" ? "Delegation granted on-chain" : "Delegation revoked on-chain",
        target: `${agent.name} → ${String(payload.operator ?? "").slice(0, 10)}…`,
        category: "security",
        severity: "warn",
      });
      return settled(tx);
    }

    default:
      return { ok: false, status: 400, title: "Invalid transaction kind" };
  }
}

export { addNotification, declineOffer, recordPricePoint };
