import { NextResponse } from "next/server";
import { setWalletChain } from "@/lib/db";
import { jsonProblem, parseBody } from "@/lib/api-utils";
import { createSessionToken, getRequestSession, sessionCookie } from "@/lib/session";
import { activeChain } from "@/lib/chain/registry";

export const dynamic = "force-dynamic";

/** Switch the wallet session's chain. Only the active deployment chain is accepted. */
export async function POST(req: Request) {
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { chainId } = parsed.body;
  const supported = activeChain().id;
  if (typeof chainId !== "number" || chainId !== supported) {
    return jsonProblem(400, "Unsupported chain", `chainId must be ${supported} (the active deployment chain)`);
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
