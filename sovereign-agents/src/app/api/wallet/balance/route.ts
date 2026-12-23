import { NextResponse } from "next/server";
import { getRequestSession } from "@/lib/session";
import { getPublicClient } from "@/lib/chain/server";

export const dynamic = "force-dynamic";

/**
 * Wallet balance from the configured chain (real RPC read). When the chain
 * is unreachable the balance is null and `chainOk: false` is reported.
 */
export async function GET(req: Request) {
  const session = getRequestSession(req);
  if (!session) {
    return NextResponse.json(
      { balanceEth: null, chainOk: false, wallet: null },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  const client = getPublicClient();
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
  return NextResponse.json(
    {
      balanceEth,
      chainOk,
      blockNumber,
      wallet: {
        address: session.address,
        chainId: session.chainId,
        provider: session.provider,
        connectedAt: new Date(session.issuedAt).toISOString(),
        expiresAt: session.expiresAt,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
