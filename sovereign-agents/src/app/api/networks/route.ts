import { NextResponse } from "next/server";
import { NETWORKS, DEPLOY_TARGETS } from "@/lib/networks";
import { getNetworkStatuses, getPrices, networkRpcSource, type NetworkStatus } from "@/lib/markets";
import { deploymentSummary } from "@/lib/chain/multichain";

export const dynamic = "force-dynamic";

/**
 * Multichain directory with live RPC status, deployment status per network
 * and live native-token prices. Public, no-store.
 */
export async function GET() {
  const [statuses, prices] = await Promise.all([
    getNetworkStatuses().catch((): Record<string, NetworkStatus> => ({})),
    getPrices().catch(() => null),
  ]);
  const deployments = deploymentSummary();
  const deployByKey = new Map(deployments.map((d) => [d.key, d]));
  const networks = NETWORKS.map((n) => {
    const st = statuses[n.key];
    const dep = deployByKey.get(n.key);
    return {
      key: n.key,
      chainId: n.chainId,
      chainLabel: n.chainLabel ?? null,
      vm: n.vm ?? "evm",
      name: n.name,
      shortName: n.shortName,
      symbol: n.symbol,
      coingeckoId: n.coingeckoId,
      logo: n.logo,
      color: n.color,
      explorerUrl: n.explorerUrl,
      testnet: n.testnet,
      deployTarget: n.deployTarget,
      rpcSource: networkRpcSource(n),
      rpcUrl: n.key === "devnet" ? "/api/rpc" : `/api/rpc/${n.key}`,
      publicRpc: n.publicRpc ?? null,
      wsUrl: n.wsUrl ?? null,
      faucetUrl: n.faucetUrl ?? null,
      status: st
        ? { ok: st.ok, blockNumber: st.blockNumber, gasGwei: st.gasGwei, latencyMs: st.latencyMs, error: st.error ?? null, checkedAt: st.checkedAt }
        : { ok: false, blockNumber: null, gasGwei: null, latencyMs: null, error: "not checked", checkedAt: null },
      deployment: dep && dep.deployed
        ? { deployed: true, deployedAt: dep.deployedAt, deployer: dep.deployer, contracts: dep.contracts }
        : { deployed: false, deployedAt: null, deployer: null, contracts: null },
      price: prices
        ? prices[n.coingeckoId as keyof typeof prices] && typeof (prices[n.coingeckoId as keyof typeof prices] as { usd?: number }).usd === "number"
          ? (prices[n.coingeckoId as keyof typeof prices] as { usd: number }).usd
          : null
        : null,
    };
  });
  return NextResponse.json(
    {
      networks,
      deployTargets: DEPLOY_TARGETS.map((n) => n.key),
      prices: prices
        ? {
            ETH: prices.ethereum.usd,
            POL: prices["polygon-ecosystem-token"].usd,
            STRK: prices.starknet?.usd ?? null,
            change24h: {
              ETH: prices.ethereum.change24h ?? null,
              POL: prices["polygon-ecosystem-token"].change24h ?? null,
              STRK: prices.starknet?.change24h ?? null,
            },
            source: prices.source,
            fetchedAt: prices.fetchedAt,
          }
        : null,
      generatedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
