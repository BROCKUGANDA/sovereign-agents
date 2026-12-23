import { NextResponse } from "next/server";
import { setWalletChain } from "@/lib/db";
import { jsonProblem, parseBody } from "@/lib/api-utils";
import { createSessionToken, getRequestSession, sessionCookie } from "@/lib/session";
import { networkByChainId } from "@/lib/networks";

export const dynamic = "force-dynamic";

/**
 * Switch the wallet session's chain. Any network in the registry
 * (src/lib/networks.ts) is accepted — the session cookie is re-issued for
 * the new chain id.
 */
export async function POST(req: Request) {
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { chainId } = parsed.body;
  if (typeof chainId !== "number" || !networkByChainId(chainId)) {
    return jsonProblem(400, "Unsupported chain", "chainId must be a network from the multichain registry");
  }
  const session = getRequestSession(req);
  if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet before switching networks");
  setWalletChain(chainId);
  const { token } = createSessionToken({
    address: session.address,
    chainId,
    provider: session.provider,
    simulated: session.simulated,
  });
  const res = NextResponse.json({ ok: true, chainId }, { headers: { "Cache-Control": "no-store" } });
  res.headers.append("Set-Cookie", sessionCookie(req, token));
  return res;
}
