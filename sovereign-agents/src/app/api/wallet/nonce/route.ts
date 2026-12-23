import { NextResponse } from "next/server";
import { buildSignInMessage, issueNonce } from "@/lib/session";
import { isAddress, jsonProblem } from "@/lib/security";

export const dynamic = "force-dynamic";

/**
 * Issue a one-time sign-in nonce (5 minute TTL) and the exact SIWE-style
 * message to sign. The nonce is single-use — a replay returns 400.
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const address = searchParams.get("address");
  if (!isAddress(address)) return jsonProblem(400, "Invalid address");
  const chainId = Number(searchParams.get("chainId") ?? 1);
  const safeChainId = Number.isFinite(chainId) && chainId > 0 ? Math.floor(chainId) : 1;
  const host = req.headers.get("x-forwarded-host")?.split(",")[0].trim() || req.headers.get("host") || "localhost:3000";
  const { nonce, expiresAt } = issueNonce();
  const issuedAt = new Date().toISOString();
  const expiry = new Date(expiresAt).toISOString();
  const message = buildSignInMessage({ address, chainId: safeChainId, nonce, issuedAt, expiresAt: expiry, host });
  return NextResponse.json(
    { nonce, expiresAt, message },
    { headers: { "Cache-Control": "no-store" } }
  );
}
