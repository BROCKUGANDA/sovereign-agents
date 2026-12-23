import { NextResponse } from "next/server";
import { addAudit, cancelBundle, createTx, getAgentById, getBundle, purchaseBundle } from "@/lib/db";
import { getSession, jsonProblem, ok, parseBody } from "@/lib/api-utils";
import { bundleActionSchema } from "@/lib/schemas";
import { abiOf, contractAddress, decodeFirstEvent, isDeployed, verifyReceipt } from "@/lib/chain/server";
import { getAddress } from "viem";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bundle = getBundle(id);
  if (!bundle) return jsonProblem(404, "Bundle not found");
  const agentNames: Record<string, string> = {};
  for (const item of bundle.items) {
    const a = getAgentById(item.agentId);
    if (a) agentNames[a.id] = a.name;
  }
  return ok({ bundle, agentNames });
}

/**
 * POST /api/marketplace/bundles/[id]
 *  - action=cancel: seller cancels an active bundle.
 *  - action=buy: buyer submits one fillOrder transaction hash per item. Every
 *    receipt is verified on-chain (buyer, seller, token, price, marketplace
 *    contract) before any ownership changes are persisted.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bundle = getBundle(id);
  if (!bundle) return jsonProblem(404, "Bundle not found");

  const parsedBody = await parseBody(req);
  if (!parsedBody.ok) return parsedBody.response;
  const validated = bundleActionSchema.safeParse(parsedBody.body);
  if (!validated.success) {
    return jsonProblem(400, "Invalid request", validated.error.issues.map((i) => i.message).join("; "));
  }
  const session = getSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to manage bundles");

  if (validated.data.action === "cancel") {
    if (bundle.seller.toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Not the seller", "Only the bundle seller can cancel it");
    }
    const cancelled = cancelBundle(id, session.address);
    if (!cancelled) return jsonProblem(409, "Bundle is not active");
    addAudit({ actor: session.address, action: "Bundle cancelled", target: bundle.name, category: "marketplace", severity: "info" });
    return ok({ bundle: cancelled });
  }

  if (bundle.status !== "active") return jsonProblem(409, "Bundle is not active");
  if (bundle.seller.toLowerCase() === session.address.toLowerCase()) {
    return jsonProblem(409, "Own bundle", "You cannot buy your own bundle");
  }

  const hashes = validated.data.txHashes ?? [];
  if (hashes.length !== bundle.items.length) {
    return jsonProblem(400, "Transaction hashes required", `Submit exactly ${bundle.items.length} fillOrder hashes (one per bundle item)`);
  }
  if (!isDeployed()) return jsonProblem(503, "Chain not deployed", "The contract suite is not deployed on the configured chain");

  const marketplace = contractAddress("marketplace");
  const verifiedHashes: string[] = [];
  const summary: { label: string; value: string }[] = [{ label: "Bundle", value: bundle.name }];

  for (let i = 0; i < bundle.items.length; i += 1) {
    const item = bundle.items[i];
    const agent = getAgentById(item.agentId);
    if (!agent) return jsonProblem(404, "Agent not found", item.agentId);
    let receipt;
    try {
      receipt = await verifyReceipt(hashes[i], { from: session.address, to: marketplace });
    } catch (e) {
      return jsonProblem(400, "Transaction not verified", `${agent.name}: ${e instanceof Error ? e.message : String(e)}`);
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
    if (!filled) return jsonProblem(400, "OrderFilled event missing", `${agent.name}: the transaction did not settle an order`);
    if (getAddress(filled.args.buyer as string).toLowerCase() !== session.address.toLowerCase()) {
      return jsonProblem(403, "Buyer mismatch", `${agent.name}: settlement buyer is a different address`);
    }
    if (getAddress(filled.args.seller as string).toLowerCase() !== bundle.seller.toLowerCase()) {
      return jsonProblem(403, "Seller mismatch", `${agent.name}: settlement seller is not the bundle seller`);
    }
    if (String(filled.args.tokenId) !== String(agent.tokenId)) {
      return jsonProblem(400, "Token mismatch", `${agent.name}: the filled order is for a different token`);
    }
    const expectedWei = BigInt(Math.round(item.priceEth * 1e6)) * 10n ** 12n;
    if (BigInt(filled.args.price as bigint) !== expectedWei) {
      return jsonProblem(400, "Price mismatch", `${agent.name}: the filled order price does not match the bundle item`);
    }
    verifiedHashes.push(receipt.hash);
    const priceEth = Number(filled.args.price as bigint) / 1e18;
    createTx({
      hash: receipt.hash,
      kind: "bundle-buy",
      title: `Bundle purchase · ${bundle.name} · ${agent.name}`,
      from: session.address,
      to: marketplace,
      valueEth: priceEth,
      blockNumber: receipt.blockNumber,
      summary: [
        ...summary,
        { label: "Agent", value: agent.name },
        { label: "Item price", value: `${priceEth} ETH` },
        { label: "Creator royalty", value: `${Number(filled.args.royaltyAmount as bigint) / 1e18} ETH (ERC-2981)` },
        { label: "Platform fee", value: `${Number(filled.args.feeAmount as bigint) / 1e18} ETH` },
      ],
    });
  }

  const purchased = purchaseBundle(id, session.address, { txHashes: verifiedHashes });
  if (!purchased) return jsonProblem(409, "Bundle purchase failed", "Ownership could not be reconciled after settlement");
  addAudit({
    actor: session.address,
    action: "Bundle purchased",
    target: `${bundle.name} · ${purchased.agents.length} agents for ${purchased.bundle.priceEth} ETH`,
    category: "marketplace",
    severity: "info",
  });
  return NextResponse.json({ bundle: purchased.bundle, agents: purchased.agents, txHashes: verifiedHashes }, { headers: { "Cache-Control": "no-store" } });
}

export { };
