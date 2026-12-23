import { NextResponse } from "next/server";
import { db, persistenceStatus, platformStats } from "@/lib/db";
import { getPublicClient } from "@/lib/chain/server";
import { activeChain } from "@/lib/chain/registry";
import { indexerStatus } from "@/lib/chain/indexer";

export const dynamic = "force-dynamic";

const startedAt = Date.now();

/** Liveness/readiness probe for load balancers and uptime monitors. */
export async function GET() {
  const mem = process.memoryUsage();
  const persistence = await persistenceStatus().catch(() => null);
  const client = getPublicClient();
  let chain: { ok: boolean; blockNumber?: number } = { ok: false };
  if (client) {
    try {
      chain = { ok: true, blockNumber: Number(await client.getBlockNumber()) };
    } catch {
      chain = { ok: false };
    }
  }
  const indexer = await indexerStatus().catch(() => null);

  return NextResponse.json(
    {
      status: "ok",
      uptimeSec: Math.round((Date.now() - startedAt) / 1000),
      version: "3.0.0",
      timestamp: new Date().toISOString(),
      node: process.version,
      memory: {
        heapUsedMb: Math.round(mem.heapUsed / 1048576),
        rssMb: Math.round(mem.rss / 1048576),
      },
      persistence: {
        state: persistence?.state ?? "file",
        postgres: persistence?.postgres ?? { enabled: false, ok: false },
        redis: persistence?.redis ?? { enabled: false, ok: false },
      },
      chain: {
        chainId: activeChain().id,
        name: activeChain().name,
        deployed: !!db.chain,
        rpcOk: chain.ok,
        blockNumber: chain.blockNumber ?? null,
        contracts: db.chain?.contracts ?? null,
        deployer: db.chain?.deployer ?? null,
        indexer: indexer,
      },
      data: {
        agents: db.agents.length,
        listings: db.listings.length,
        collections: db.collections.length,
        creators: db.creators.length,
        reviews: db.reviews.length,
        questions: db.questions.length,
        deployments: db.deployments.length,
        pendingModeration: db.moderation.filter((m) => m.status === "pending").length,
        txs: db.txs.length,
      },
      platform: platformStats(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
