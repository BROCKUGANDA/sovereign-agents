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
  purchaseListing,
  recordPricePoint,
  transferAgent,
  acceptOffer,
  declineOffer,
  createListing,
  placeOffer,
} from "@/lib/db";
import { METAVERSE_REGIONS } from "@/lib/catalog";
import { chainNameById } from "@/lib/chain/registry";
import type { TxRecord } from "@/lib/types";
import { confirmGenesisMint, getMintLifecycle, markLifecycleSubmitted, markLifecycleFailed, GenesisError } from "@/lib/genesis-protocol";
import { confirmMigrationClaim, getMigrationClaim, MigrationError } from "@/lib/chain/migrate-v2";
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
  "auction-create",
  "auction-bid",
  "auction-settle",
  "auction-cancel",
  "migration-claim",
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
    case "migration-claim": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the owner", detail: "Only the current owner can submit a migration claim" };
      }
      const claim = getMigrationClaim(agentId);
      if (!claim || claim.status !== "pending" || !claim.voucher) {
        return { ok: false, status: 409, title: "No pending migration claim", detail: "Prepare a migration claim after the chain is on the V2 suite" };
      }
      const identity = contractAddress("identity");
      if (receipt.to?.toLowerCase() !== identity.toLowerCase()) {
        return { ok: false, status: 400, title: "Not an identity migration", detail: "Transaction did not call the V2 identity contract" };
      }
      const minted = decodeFirstEvent<{ tokenId: bigint; to: string; metadataURI: string; royaltyBps: bigint }>(
        receipt.logs,
        identity,
        abiOf("AgentIdentityNFTV2"),
        "IdentityMinted"
      );
      if (!minted) return { ok: false, status: 400, title: "Mint event missing", detail: "The transaction did not emit IdentityMinted" };
      if (getAddress(minted.args.to as string).toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Migration recipient mismatch", detail: "The replacement token was not minted to the connected owner" };
      }
      const genesisEvent = decodeFirstEvent<{ tokenId: bigint; agentIdHash: string; tier: number; edition: number }>(
        receipt.logs,
        identity,
        abiOf("AgentIdentityNFTV2"),
        "GenesisMinted"
      );
      if (!genesisEvent) return { ok: false, status: 400, title: "Genesis event missing", detail: "The migration mint was not a voucher-enforced genesis mint" };
      if (String(genesisEvent.args.agentIdHash ?? "").toLowerCase() !== String(claim.voucher.agentIdHash).toLowerCase()) {
        return { ok: false, status: 409, title: "Agent identity mismatch", detail: "The minted token does not match the prepared migration voucher" };
      }
      if (Number(genesisEvent.args.tier) !== claim.voucher.tier || Number(genesisEvent.args.edition) !== claim.voucher.edition) {
        return { ok: false, status: 409, title: "Migration voucher mismatch", detail: "The on-chain tier or edition does not match the prepared migration voucher" };
      }
      const tokenId = minted.args.tokenId.toString();
      let confirmed: { claim: typeof claim; tokenId: string };
      try {
        confirmed = confirmMigrationClaim({
          agentId,
          actor,
          txHash: receipt.hash,
          chainId,
          tokenId,
          contractAddress: identity,
          metadataURI: String(minted.args.metadataURI ?? ""),
          blockNumber: receipt.blockNumber,
        });
      } catch (e) {
        if (e instanceof MigrationError) return { ok: false, status: e.status, title: "Migration claim rejected", detail: e.message };
        return { ok: false, status: 500, title: "Migration claim failed", detail: e instanceof Error ? e.message : String(e) };
      }
      const tx = createTx({
        ...base,
        to: identity,
        summary: [
          { label: "Operation", value: `Migrate ${agent.name} to V2 identity` },
          { label: "Legacy token", value: `${claim.legacyContract} #${claim.legacyTokenId}` },
          { label: "New token", value: `#${confirmed.tokenId}` },
          { label: "Standard", value: "ERC-721 · AgentIdentityNFTV2 (migration claim)" },
          { label: "Network", value: chainNameById(chainId) },
        ],
      });
      addAudit({ actor, action: "Agent identity migration claimed", target: `${agent.name} · V2 token #${confirmed.tokenId}`, category: "contracts", severity: "info" });
      return settled(tx);
    }

    case "mint": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the owner", detail: "Connect the wallet that owns this draft" };
      }
      if (agent.status !== "draft") return { ok: false, status: 409, title: "Already minted", detail: "This agent is already minted" };

      const lifecycle = getMintLifecycle(agent.id);
      if (!lifecycle) {
        return { ok: false, status: 409, title: "Prepare the mint first", detail: "Call prepare-mint so the platform assigns a genesis tier and signs a supply-enforcing voucher" };
      }
      if (lifecycle.consumed) {
        return { ok: false, status: 409, title: "Already minted", detail: "This genesis mint is already consumed" };
      }
      const identity = contractAddress("identity");
      if (receipt.to?.toLowerCase() !== identity.toLowerCase()) {
        return { ok: false, status: 400, title: "Not an identity mint", detail: "Transaction did not call the identity contract" };
      }
      const minted = decodeFirstEvent<{ tokenId: bigint; to: string; metadataURI: string; royaltyBps: bigint }>(
        receipt.logs,
        identity,
        abiOf("AgentIdentityNFTV2"),
        "IdentityMinted"
      );
      if (!minted) {
        return { ok: false, status: 400, title: "Mint event missing", detail: "The transaction did not emit IdentityMinted" };
      }
      const to = getAddress(minted.args.to as string).toLowerCase();
      if (to !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Mint recipient mismatch", detail: "The token was minted to a different address" };
      }
      const genesisEvent = decodeFirstEvent<{ tokenId: bigint; to: string; agentIdHash: string; tier: number; edition: number }>(
        receipt.logs,
        identity,
        abiOf("AgentIdentityNFTV2"),
        "GenesisMinted"
      );
      if (!genesisEvent) {
        return { ok: false, status: 400, title: "Genesis event missing", detail: "The mint did not emit GenesisMinted - it was not a voucher-enforced genesis mint" };
      }
      const tiers = ["initiate", "ascendant", "elite", "sovereign", "transcendent"];
      if (genesisEvent.args.tier !== undefined && Number(genesisEvent.args.tier) !== tiers.indexOf(lifecycle.tier)) {
        return { ok: false, status: 409, title: "Tier mismatch", detail: "The on-chain tier does not match the authoritative genesis record" };
      }
      if (genesisEvent.args.edition !== undefined && Number(genesisEvent.args.edition) !== lifecycle.editionNumber) {
        return { ok: false, status: 409, title: "Edition mismatch", detail: "The on-chain edition does not match the prepared reservation" };
      }
      const tokenId = minted.args.tokenId.toString();
      const metadataURI = String(minted.args.metadataURI ?? "");
      markLifecycleSubmitted(agent.id, receipt.hash, actor);
      try {
        const confirmed = await confirmGenesisMint({
          agentId: agent.id,
          actor,
          txHash: receipt.hash,
          chainId,
          tokenId,
          contractAddress: identity,
          metadataURI,
          blockNumber: receipt.blockNumber,
        });
        if (!confirmed.metadataVerified) {
          return { ok: false, status: 409, title: "Metadata verification pending", detail: "Token #" + tokenId + " is confirmed on-chain but metadata verification needs recovery. Visit the Agent Passport or call the genesis recovery action." };
        }
      } catch (e) {
        if (e instanceof GenesisError) return { ok: false, status: e.status, title: e.title, detail: e.message };
        markLifecycleFailed(agent.id, e instanceof Error ? e.message : String(e), actor);
        return { ok: false, status: 500, title: "Mint processing failed", detail: e instanceof Error ? e.message : String(e) };
      }
      const confirmedAgent = getAgentById(agent.id);
      const tx = createTx({
        ...base,
        to: identity,
        summary: [
          { label: "Operation", value: "Mint " + (confirmedAgent?.name ?? agent.name) },
          { label: "Standard", value: "ERC-721 - AgentIdentityNFTV2 (voucher-enforced)" },
          { label: "Token", value: "#" + tokenId },
          { label: "Genesis tier", value: lifecycle.tier.toUpperCase() + " - edition #" + lifecycle.editionNumber },
          { label: "Origin", value: lifecycle.source },
          { label: "Network", value: chainNameById(chainId) },
        ],
      });
      addAudit({ actor, action: "Agent minted via genesis voucher", target: agent.name + " - token #" + tokenId + " - " + lifecycle.tier, category: "contracts", severity: "info" });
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
      if (getAddress(filled.args.seller as string).toLowerCase() !== listing.seller.toLowerCase()) {
        return { ok: false, status: 403, title: "Seller mismatch", detail: "The filled order seller is not the listing seller" };
      }
      const agent = getAgentById(listing.agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (String(filled.args.tokenId) !== String(agent.tokenId)) {
        return { ok: false, status: 400, title: "Token mismatch", detail: "The filled order is for a different token" };
      }
      const price = Number(filled.args.price as bigint) / 1e18;
      if (!Number.isFinite(price) || price <= 0) {
        return { ok: false, status: 400, title: "Invalid settlement price", detail: "The filled order price is not valid" };
      }
      // Apply the domain mutation before recording the tx record so a rejected
      // purchase cannot later be replayed as an already-succeeded transaction.
      const purchase = purchaseListing(listing.id, actor, receipt.hash, price);
      if (!purchase) return { ok: false, status: 409, title: "Purchase failed", detail: "The listing could not be settled" };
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
      addAudit({ actor, action: "Agent purchased", target: `${agent.name} for ${price} ETH`, category: "marketplace", severity: "info" });
      return settled(tx);
    }

    case "accept-offer": {
      const offerId = typeof payload.offerId === "string" ? payload.offerId : "";
      if (!offerId) return { ok: false, status: 400, title: "Invalid offer", detail: "offerId is required" };
      const listing = db.listings.find((l) => (l.offers ?? []).some((o) => o.id === offerId));
      if (!listing) return { ok: false, status: 404, title: "Offer not found" };
      const offer = (listing.offers ?? []).find((o) => o.id === offerId);
      if (!offer || offer.status !== "active") return { ok: false, status: 409, title: "Offer is not active" };
      if (listing.status !== "active") return { ok: false, status: 409, title: "Listing is no longer active" };
      if (listing.seller.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the seller", detail: "Only the listing seller can accept an offer" };
      }
      const agent = getAgentById(listing.agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      // Acceptance is an ERC-721 transfer from the seller to the offerer. Verify
      // the actual receipt instead of trusting an arbitrary transaction hash.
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
      if (getAddress(transferEvent.args.from as string).toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Transfer sender mismatch", detail: "The NFT was not transferred by the seller" };
      }
      if (getAddress(transferEvent.args.to as string).toLowerCase() !== offer.from.toLowerCase()) {
        return { ok: false, status: 400, title: "Transfer recipient mismatch", detail: "The transfer recipient is not the offerer" };
      }
      if (String(transferEvent.args.tokenId) !== String(agent.tokenId)) {
        return { ok: false, status: 400, title: "Token mismatch", detail: "The transfer event is for a different token" };
      }
      const accepted = acceptOffer(offerId, receipt.hash);
      if (!accepted) return { ok: false, status: 409, title: "Offer could not be accepted", detail: "The offer is no longer active" };
      const tx = createTx({
        ...base,
        to: identity,
        valueEth: 0,
        summary: [
          { label: "Operation", value: `Accept offer for ${accepted.agent.name}` },
          { label: "Offerer", value: accepted.offer.from },
          { label: "Amount", value: `${accepted.offer.amountEth} ETH (off-chain offer terms)` },
        ],
      });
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
        optimizedCid: assetState.optimizedCid,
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
      const marketplace = contractAddress("marketplace");
      if (receipt.to?.toLowerCase() !== marketplace.toLowerCase()) {
        return { ok: false, status: 400, title: "Not a marketplace cancellation", detail: "Transaction did not call the marketplace" };
      }
      const cancelled = cancelListing(listingId, receipt.hash);
      if (!cancelled) return { ok: false, status: 409, title: "Cancel failed" };
      const tx = createTx({ ...base, to: marketplace, valueEth: 0 });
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

    case "auction-create": {
      const agentId = typeof payload.agentId === "string" ? payload.agentId : "";
      const agent = getAgentById(agentId);
      if (!agent) return { ok: false, status: 404, title: "Agent not found" };
      if (agent.owner.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the owner", detail: "Only the owner can open an auction" };
      }
      if (agent.status === "draft") return { ok: false, status: 409, title: "Mint first", detail: "Mint the agent before opening an auction" };
      if (db.listings.some((l) => l.agentId === agent.id && l.status === "active")) {
        return { ok: false, status: 409, title: "Already listed", detail: "This agent already has an active listing" };
      }
      const auction = contractAddress("auction");
      if (receipt.to?.toLowerCase() !== auction.toLowerCase()) {
        return { ok: false, status: 400, title: "Not an auction transaction", detail: "Transaction did not call the auction contract" };
      }
      const ev = decodeFirstEvent<{ auctionId: bigint; seller: string; tokenId: bigint; reservePrice: bigint; endsAt: bigint }>(
        receipt.logs,
        auction,
        abiOf("AgentAuction"),
        "AuctionCreated"
      );
      if (!ev) {
        return { ok: false, status: 400, title: "AuctionCreated event missing", detail: "The transaction did not open an auction" };
      }
      if (getAddress(ev.args.seller as string).toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Seller mismatch", detail: "The auction seller is a different address" };
      }
      if (String(ev.args.tokenId) !== String(agent.tokenId)) {
        return { ok: false, status: 400, title: "Token mismatch", detail: "The auction is for a different token" };
      }
      const reserveEth = Number(ev.args.reservePrice as bigint) / 1e18;
      const auctionId = ev.args.auctionId.toString();
      const endsAt = new Date(Number(ev.args.endsAt as bigint) * 1000).toISOString();
      const listing = createListing({
        agentId: agent.id,
        seller: actor,
        type: "auction",
        priceEth: reserveEth,
        txHash: receipt.hash,
        auctionId,
      });
      if (!listing) return { ok: false, status: 409, title: "Auction listing failed", detail: "The listing could not be created" };
      listing.auctionId = auctionId;
      listing.endsAt = endsAt;
      const tx = createTx({
        ...base,
        to: auction,
        summary: [
          { label: "Operation", value: `Open auction · ${agent.name}` },
          { label: "Auction ID", value: `#${auctionId}` },
          { label: "Reserve", value: `${reserveEth} ETH` },
          { label: "Ends", value: endsAt },
        ],
      });
      addAudit({ actor, action: "Auction opened on-chain", target: `${agent.name} · auction #${auctionId}`, category: "marketplace", severity: "info" });
      return settled(tx);
    }

    case "auction-bid": {
      const listingId = typeof payload.listingId === "string" ? payload.listingId : "";
      const listing = getListing(listingId);
      if (!listing) return { ok: false, status: 404, title: "Listing not found" };
      if (listing.status !== "active") return { ok: false, status: 409, title: "Listing is no longer active" };
      if (!listing.auctionId) return { ok: false, status: 400, title: "Not an on-chain auction", detail: "This listing has no on-chain auction id" };
      const auction = contractAddress("auction");
      if (receipt.to?.toLowerCase() !== auction.toLowerCase()) {
        return { ok: false, status: 400, title: "Not an auction bid", detail: "Transaction did not call the auction contract" };
      }
      const ev = decodeFirstEvent<{ auctionId: bigint; bidder: string; amount: bigint }>(
        receipt.logs,
        auction,
        abiOf("AgentAuction"),
        "BidPlaced"
      );
      if (!ev) return { ok: false, status: 400, title: "BidPlaced event missing", detail: "The transaction did not place a bid" };
      if (String(ev.args.auctionId) !== listing.auctionId) {
        return { ok: false, status: 400, title: "Auction mismatch", detail: "The bid is for a different auction" };
      }
      if (getAddress(ev.args.bidder as string).toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Bidder mismatch", detail: "The bidder is a different address" };
      }
      const amountEth = Number(ev.args.amount as bigint) / 1e18;
      const tx = createTx({
        ...base,
        to: auction,
        valueEth: amountEth,
        summary: [
          { label: "Operation", value: "On-chain auction bid" },
          { label: "Listing", value: listingId },
          { label: "Amount", value: `${amountEth} ETH` },
        ],
      });
      const offer = placeOffer(listing.id, actor, amountEth, "On-chain bid");
      if (!offer) return { ok: false, status: 409, title: "Bid could not be recorded", detail: "The bid event was verified but the offer record could not be stored" };
      return settled(tx);
    }

    case "auction-settle": {
      const listingId = typeof payload.listingId === "string" ? payload.listingId : "";
      const listing = getListing(listingId);
      if (!listing) return { ok: false, status: 404, title: "Listing not found" };
      if (listing.status !== "active") return { ok: false, status: 409, title: "Listing is no longer active" };
      if (!listing.auctionId) return { ok: false, status: 400, title: "Not an on-chain auction", detail: "This listing has no on-chain auction id" };
      const auction = contractAddress("auction");
      if (receipt.to?.toLowerCase() !== auction.toLowerCase()) {
        return { ok: false, status: 400, title: "Not an auction settlement", detail: "Transaction did not call the auction contract" };
      }
      const ev = decodeFirstEvent<{ auctionId: bigint; winner: string; amount: bigint; royaltyAmount: bigint; feeAmount: bigint }>(
        receipt.logs,
        auction,
        abiOf("AgentAuction"),
        "AuctionSettled"
      );
      if (!ev) return { ok: false, status: 400, title: "AuctionSettled event missing", detail: "The transaction did not settle an auction" };
      if (String(ev.args.auctionId) !== listing.auctionId) {
        return { ok: false, status: 400, title: "Auction mismatch", detail: "The settlement is for a different auction" };
      }
      const winner = getAddress(ev.args.winner as string);
      const price = Number(ev.args.amount as bigint) / 1e18;
      // The verified on-chain AuctionSettled event proves the contract's auction
      // window closed; do not reject it on server wall-clock skew.
      const purchase = purchaseListing(listing.id, winner, receipt.hash, price, { allowUnendedAuction: true });
      if (!purchase) {
        return { ok: false, status: 409, title: "Settlement could not be recorded", detail: "The auction listing could not be settled" };
      }
      const tx = createTx({
        ...base,
        to: auction,
        valueEth: price,
        summary: [
          { label: "Operation", value: "Settle on-chain auction" },
          { label: "Winner", value: winner },
          { label: "Price", value: `${price} ETH` },
          { label: "Creator royalty", value: `${Number(ev.args.royaltyAmount as bigint) / 1e18} ETH (ERC-2981)` },
          { label: "Platform fee", value: `${Number(ev.args.feeAmount as bigint) / 1e18} ETH` },
        ],
      });
      addAudit({ actor, action: "Auction settled", target: `${purchase.agent.name} → ${winner} for ${price} ETH`, category: "marketplace", severity: "info" });
      return settled(tx);
    }

    case "auction-cancel": {
      const listingId = typeof payload.listingId === "string" ? payload.listingId : "";
      const listing = getListing(listingId);
      if (!listing) return { ok: false, status: 404, title: "Listing not found" };
      if (listing.status !== "active") return { ok: false, status: 409, title: "Listing is no longer active" };
      if (listing.seller.toLowerCase() !== actor.toLowerCase()) {
        return { ok: false, status: 403, title: "Not the seller", detail: "Only the seller can cancel this auction" };
      }
      if (!listing.auctionId) return { ok: false, status: 400, title: "Not an on-chain auction", detail: "This listing has no on-chain auction id" };
      const auction = contractAddress("auction");
      if (receipt.to?.toLowerCase() !== auction.toLowerCase()) {
        return { ok: false, status: 400, title: "Not an auction cancellation", detail: "Transaction did not call the auction contract" };
      }
      const ev = decodeFirstEvent<{ auctionId: bigint }>(receipt.logs, auction, abiOf("AgentAuction"), "AuctionCancelled");
      if (!ev) return { ok: false, status: 400, title: "AuctionCancelled event missing" };
      if (String(ev.args.auctionId) !== listing.auctionId) {
        return { ok: false, status: 400, title: "Auction mismatch" };
      }
      const tx = createTx({
        ...base,
        to: auction,
        summary: [
          { label: "Operation", value: "Cancel on-chain auction" },
          { label: "Listing", value: listingId },
          { label: "Auction ID", value: `#${listing.auctionId}` },
        ],
      });
      const cancelled = cancelListing(listingId, tx.hash);
      if (!cancelled) return { ok: false, status: 409, title: "Cancel failed" };
      addAudit({ actor, action: "Auction cancelled on-chain", target: listingId, category: "marketplace", severity: "info" });
      return settled(tx);
    }

    default:
      return { ok: false, status: 400, title: "Invalid transaction kind" };
  }
}

export { addNotification, declineOffer, recordPricePoint };
