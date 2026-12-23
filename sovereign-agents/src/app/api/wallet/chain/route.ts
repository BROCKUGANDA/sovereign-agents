import { NextResponse } from "next/server";
import { setWalletChain } from "@/lib/db";
import { jsonProblem, parseBody } from "@/lib/api-utils";
import { CHAIN_IDS } from "@/lib/catalog";
import { createSessionToken, getRequestSession, sessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const { chainId } = parsed.body;
  if (typeof chainId !== "number" || !CHAIN_IDS.includes(chainId)) {
    return jsonProblem(400, "Unsupported chain", `chainId must be one of: ${CHAIN_IDS.join(", ")}`);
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
