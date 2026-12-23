/**
 * Chain bootstrap: after the contract suite is deployed, ensure the seeded
 * agents have real on-chain identities and the seeded listings have signed
 * EIP-712 marketplace orders so the devnet UI is backed by the chain.
 *
 * Runs once per fresh chain deployment (flagged via `db.chain.bootstrapped`)
 * and is idempotent: existing tokens are detected by reading `ownerOf`.
 */
import { createWalletClient, http, parseEther } from "viem";
import { db, persistNow } from "@/lib/db";
import type { ChainDeployment } from "@/lib/db";
import {
  abiOf,
  getDeployerAccount,
  getPublicClient,
  getChainDefinition,
  rpcUrl,
} from "./server";
import { MARKETPLACE_DOMAIN_NAME, MARKETPLACE_DOMAIN_VERSION, MARKETPLACE_EIP712_TYPES } from "./config";

export interface BootstrapResult {
  ok: boolean;
  minted: number;
  orders: number;
  skipped: number;
  error?: string;
}

function orderInput(agent: { tokenId?: string }, seller: `0x${string}`, priceWei: bigint, nonce: bigint, deadline: bigint) {
  return {
    seller,
    tokenId: BigInt(agent.tokenId!),
    paymentToken: "0x0000000000000000000000000000000000000000" as `0x${string}`,
    price: priceWei,
    nonce,
    deadline,
  };
}

export async function bootstrapChain(deployment: ChainDeployment): Promise<BootstrapResult> {
  const client = getPublicClient();
  const deployer = getDeployerAccount();
  if (!client || !deployer || !rpcUrl()) {
    return { ok: false, minted: 0, orders: 0, skipped: 0, error: "Chain is not configured" };
  }
  const wallet = createWalletClient({
    account: deployer,
    chain: getChainDefinition(),
    transport: http(rpcUrl()!),
  });
  const identity = deployment.contracts.identity as `0x${string}`;
  const marketplace = deployment.contracts.marketplace as `0x${string}`;
  const owner = deployer.address;
  const ownerLower = owner.toLowerCase();

  let minted = 0;
  let orders = 0;
  let skipped = 0;

  try {
    // 1. Mint every seeded non-draft agent to the deployer wallet (devnet fixture owner).
    const identityAbi = abiOf("AgentIdentityNFT") as never;
    void marketplace;
    for (const agent of db.agents) {
      if (agent.status === "draft") continue;
      let tokenId: bigint | null = null;
      if (agent.tokenId) {
        try {
          const currentOwner = await client.readContract({
            address: identity,
            abi: identityAbi,
            functionName: "ownerOf",
            args: [BigInt(agent.tokenId)],
          });
          if (String(currentOwner).toLowerCase() === ownerLower && agent.contract === identity && agent.chainId === deployment.chainId) {
            tokenId = BigInt(agent.tokenId);
            skipped++;
          }
        } catch {
          tokenId = null;
        }
      }
      if (tokenId === null) {
        const metadataURI = `https://agents.aiazimara.com/api/agents/${agent.id}/metadata`;
        const hash = await wallet.writeContract({
          address: identity,
          abi: identityAbi,
          functionName: "mint",
          args: [owner, metadataURI, owner, BigInt(agent.royaltyBps)],
        });
        const receipt = await client.waitForTransactionReceipt({ hash, timeout: 60_000 });
        if (receipt.status !== "success") throw new Error(`mint failed for ${agent.id}`);
        // tokenId = nextTokenId - 1; read totalMinted
        const total = (await client.readContract({
          address: identity,
          abi: identityAbi,
          functionName: "totalMinted",
        })) as bigint;
        tokenId = total - 1n;
        agent.tokenId = tokenId.toString();
        agent.contract = identity;
        agent.chainId = deployment.chainId;
        agent.mintedAt = new Date().toISOString();
        minted++;
      }
      agent.owner = owner;
      agent.chainId = deployment.chainId;
      agent.contract = identity;
    }

    // 2. Align listings with the fixture owner and sign EIP-712 orders for active fixed-price listings.
    for (const listing of db.listings) {
      if (listing.status !== "active") continue;
      const agent = db.agents.find((a) => a.id === listing.agentId);
      if (!agent || !agent.tokenId) continue;
      listing.seller = owner;
      if (listing.type !== "fixed") continue;

      // approve marketplace for this token (fresh chain)
      const approved = await client.readContract({
        address: identity,
        abi: identityAbi,
        functionName: "getApproved",
        args: [BigInt(agent.tokenId)],
      });
      if (String(approved).toLowerCase() !== marketplace.toLowerCase()) {
        const hash = await wallet.writeContract({
          address: identity,
          abi: identityAbi,
          functionName: "approve",
          args: [marketplace, BigInt(agent.tokenId)],
        });
        const receipt = await client.waitForTransactionReceipt({ hash, timeout: 60_000 });
        if (receipt.status !== "success") throw new Error(`approve failed for ${listing.id}`);
      }

      db.nonceCounter = (db.nonceCounter ?? 0) + 1;
      const nonce = BigInt(db.nonceCounter);
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 60 * 24 * 3600);
      const priceWei = parseEther(String(listing.priceEth));
      const order = orderInput(agent, owner, priceWei, nonce, deadline);
      const signature = await wallet.signTypedData({
        account: deployer,
        domain: {
          name: MARKETPLACE_DOMAIN_NAME,
          version: MARKETPLACE_DOMAIN_VERSION,
          chainId: deployment.chainId,
          verifyingContract: marketplace,
        },
        types: MARKETPLACE_EIP712_TYPES,
        primaryType: "Order",
        message: order,
      });
      listing.order = {
        seller: order.seller,
        tokenId: order.tokenId.toString(),
        paymentToken: order.paymentToken,
        price: order.price.toString(),
        nonce: order.nonce.toString(),
        deadline: order.deadline.toString(),
        signature,
      };
      orders++;
    }

    // 3. Seeded deployments are owned by the fixture owner.
    for (const dep of db.deployments) {
      const agent = db.agents.find((a) => a.id === dep.agentId);
      if (agent) dep.owner = agent.owner;
    }

    deployment.bootstrapped = true;
    await persistNow();
    return { ok: true, minted, orders, skipped };
  } catch (e) {
    await persistNow();
    return { ok: false, minted, orders, skipped, error: e instanceof Error ? e.message : String(e) };
  }
}
