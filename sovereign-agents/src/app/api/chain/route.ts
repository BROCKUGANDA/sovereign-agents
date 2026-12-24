import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { activeChain } from "@/lib/chain/registry";
import { getPublicClient } from "@/lib/chain/server";
import { indexerStatus } from "@/lib/chain/indexer";
import { NETWORKS, networkByKey } from "@/lib/networks";
import { getNetworkStatuses, type NetworkStatus } from "@/lib/markets";
import { deploymentSummary } from "@/lib/chain/multichain";

export const dynamic = "force-dynamic";

/**
 * Public chain configuration for clients: chain id, name and the deployed
 * contract addresses. Read by the browser before signing transactions.
 *
 * `?network=<key>` returns the config of a specific registry network
 * (deployed addresses from db.chainDeployments, RPC path /api/rpc/<key>).
 * Without it, returns the active (primary) chain plus a summary of every
 * network in the registry.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const networkKey = searchParams.get("network");

  if (networkKey) {
    const net = networkByKey(networkKey);
    if (!net) {
      return NextResponse.json(
        { error: "Unknown network", networks: NETWORKS.map((n) => n.key) },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }
    const isActive = activeChain().id === net.chainId;
    const deployment = isActive ? db.chain : db.chainDeployments?.[net.key] ?? null;
    const statuses = await getNetworkStatuses().catch((): Record<string, NetworkStatus> => ({}));
    const st = statuses[net.key];
    return NextResponse.json(
      {
        key: net.key,
        isActive,
        vm: net.vm ?? "evm",
        chainLabel: net.chainLabel ?? null,
        configured: net.vm === "cairo" ? !!st?.ok : !!deployment && !!st?.ok,
        rpcOk: st?.ok ?? false,
        blockNumber: st?.blockNumber ?? null,
        chainId: net.chainId,
        name: net.name,
        shortName: net.shortName,
        symbol: net.symbol,
        explorerUrl: net.explorerUrl,
        rpcUrl: `/api/rpc/${net.key}`,
        logo: net.logo,
        testnet: net.testnet,
        deployedAt: deployment?.deployedAt ?? null,
        deployer: deployment?.deployer ?? null,
        contracts: deployment?.contracts ?? null,
        identityVersion: deployment?.identityVersion ?? null,
        migrationRequired: deployment?.identityVersion === 1,
        voucherSigner: deployment?.voucherSigner ?? null,
        legacyDeployments: deployment?.legacyDeployments ?? [],
        migration: deployment?.migration ?? null,
        indexer: isActive ? await indexerStatus().catch(() => ({ enabled: false, lastBlock: null, eventCount: 0 })) : null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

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
      identityVersion: deployment?.identityVersion ?? null,
      migrationRequired: deployment?.identityVersion === 1,
      voucherSigner: deployment?.voucherSigner ?? null,
      legacyDeployments: deployment?.legacyDeployments ?? [],
      migration: deployment?.migration ?? null,
      indexer: idx,
      networks: NETWORKS.map((n) => ({ key: n.key, chainId: n.chainId, chainLabel: n.chainLabel ?? null, vm: n.vm ?? "evm", name: n.name, testnet: n.testnet })),
      deployments: deploymentSummary(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
