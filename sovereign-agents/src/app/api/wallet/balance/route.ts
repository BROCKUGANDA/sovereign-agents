import { NextResponse } from "next/server";
import { getRequestSession } from "@/lib/session";
import { getPublicClient, getNetworkCtx } from "@/lib/chain/server";
import { networkByKey, networkByChainId } from "@/lib/networks";
import { getPrices } from "@/lib/markets";

export const dynamic = "force-dynamic";

/**
 * Wallet balance from the configured chain (real RPC read). When the chain
 * is unreachable the balance is null and `chainOk: false` is reported.
 *
 * Multichain: `?network=<key>` (or `?chainId=<id>`) reads the balance on any
 * registry network through Alchemy. USD value comes from live price feeds.
 */
export async function GET(req: Request) {
  const session = getRequestSession(req);
  if (!session) {
    return NextResponse.json(
      { balanceEth: null, chainOk: false, wallet: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  const { searchParams } = new URL(req.url);
  const networkKey = searchParams.get("network");
  const chainIdParam = searchParams.get("chainId");
  const targetNet = networkKey ? networkByKey(networkKey) : chainIdParam ? networkByChainId(Number(chainIdParam)) : undefined;
  const ctx = targetNet ? getNetworkCtx(targetNet.key) : null;
  const client = ctx ? getPublicClient(ctx) : getPublicClient();
  let balanceEth: number | null = null;
  let chainOk = false;
  let blockNumber: number | null = null;
  if (client) {
    try {
      const wei = await client.getBalance({ address: session.address as `0x${string}` });
      balanceEth = Number(wei) / 1e18;
      blockNumber = Number(await client.getBlockNumber());
      chainOk = true;
    } catch {
      chainOk = false;
    }
  }
  const net = targetNet;
  const prices = await getPrices().catch(() => null);
  const quote = prices && net ? (net.symbol === "POL" ? prices["polygon-ecosystem-token"].usd : prices.ethereum.usd) : null;
  return NextResponse.json(
    {
      balanceEth,
      chainOk,
      blockNumber,
      symbol: net?.symbol ?? "ETH",
      network: net ? { key: net.key, chainId: net.chainId, name: net.name } : null,
      usd: balanceEth !== null && quote !== null ? Math.round(balanceEth * quote * 100) / 100 : null,
      priceUsd: quote,
      wallet: {
        address: session.address,
        chainId: net?.chainId ?? session.chainId,
        provider: session.provider,
        connectedAt: new Date(session.issuedAt).toISOString(),
        expiresAt: session.expiresAt,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
