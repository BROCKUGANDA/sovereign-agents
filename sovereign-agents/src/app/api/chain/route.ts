import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { activeChain } from "@/lib/chain/registry";
import { getPublicClient } from "@/lib/chain/server";
import { indexerStatus } from "@/lib/chain/indexer";

export const dynamic = "force-dynamic";

/**
 * Public chain configuration for clients: chain id, name and the deployed
 * contract addresses. Read by the browser before signing transactions.
 */
export async function GET() {
  const chain = activeChain();
  const deployment = db.chain;
  const client = getPublicClient();
  let blockNumber: number | null = null;
  let rpcOk = false;
  if (client) {
    try {
      blockNumber = Number(await client.getBlockNumber());
      rpcOk = true;
    } catch {
      rpcOk = false;
    }
  }
  const idx = await indexerStatus().catch(() => ({ enabled: false, lastBlock: null, eventCount: 0 }));
  return NextResponse.json(
    {
      configured: rpcOk && !!deployment,
      rpcOk,
      blockNumber,
      chainId: chain.id,
      name: chain.name,
      explorerUrl: deployment?.explorerUrl ?? "",
      rpcUrl: "/api/rpc",
      deployedAt: deployment?.deployedAt ?? null,
      deployer: deployment?.deployer ?? null,
      contracts: deployment?.contracts ?? null,
      indexer: idx,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
