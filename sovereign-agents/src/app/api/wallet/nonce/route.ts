import { NextResponse } from "next/server";
import { buildSignInMessage, issueNonceShared } from "@/lib/session";
import { isAddress, jsonProblem } from "@/lib/security";
import { activeChain } from "@/lib/chain/registry";

export const dynamic = "force-dynamic";

/**
 * Issue a one-time sign-in nonce (5 minute TTL) and the exact SIWE-style
 * message to sign. Nonces are single-use (stored in Redis when configured,
 * otherwise in-process). A replayed nonce is rejected with 400.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const address = searchParams.get("address");
  if (!isAddress(address)) return jsonProblem(400, "Invalid address");
  const chainIdParam = searchParams.get("chainId");
  const chainId = chainIdParam ? Number(chainIdParam) : activeChain().id;
  const safeChainId = Number.isFinite(chainId) && chainId > 0 ? Math.floor(chainId) : activeChain().id;
  const host = req.headers.get("x-forwarded-host")?.split(",")[0].trim() || req.headers.get("host") || "localhost:3000";
  const { nonce, expiresAt } = await issueNonceShared();
  const issuedAt = new Date().toISOString();
  const expiry = new Date(expiresAt).toISOString();
  const message = buildSignInMessage({ address, chainId: safeChainId, nonce, issuedAt, expiresAt: expiry, host });
  return NextResponse.json(
    { nonce, expiresAt, message },
    { headers: { "Cache-Control": "no-store" } }
  );
}
