import { NextResponse } from "next/server";
import { verifyMessage } from "viem";
import { connectWallet, db, disconnectWallet } from "@/lib/db";
import { jsonProblem, parseBody, requireAddress } from "@/lib/api-utils";
import { CHAIN_IDS } from "@/lib/catalog";
import { buildSignInMessage, consumeNonce, createSessionToken, sessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

const PROVIDERS = ["demo", "browser", "walletconnect", "email"];

/**
 * Create a wallet session.
 *
 *  - `browser` provider: requires a signature over the SIWE-style message
 *    returned by GET /api/wallet/nonce. The signature is verified with viem
 *    (secp256k1 / EIP-191) and the nonce is consumed (single use).
 *  - `demo` / `walletconnect` / `email` providers: the preview environment
 *    has no wallet extension, so these run in simulated mode and the session
 *    is marked `simulated: true`. No signature is verified.
 *
 * The session is returned as an HttpOnly, SameSite=Lax, HMAC-signed cookie.
 */
export async function POST(req: Request) {
  const parsed = await parseBody(req);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;
  const addr = requireAddress(body.address);
  if (!addr.ok) return addr.response;
  if (body.chainId !== undefined && !CHAIN_IDS.includes(body.chainId as number)) {
    return jsonProblem(400, "Unsupported chain", `chainId must be one of: ${CHAIN_IDS.join(", ")}`);
  }
  const chainId = typeof body.chainId === "number" ? body.chainId : 1;
  const provider = typeof body.provider === "string" && PROVIDERS.includes(body.provider) ? body.provider : "demo";

  let simulated = true;

  if (provider === "browser") {
    const nonce = body.nonce;
    const signature = body.signature;
    if (typeof nonce !== "string" || typeof signature !== "string") {
      return jsonProblem(400, "Signature required", "Browser wallet sign-in requires a nonce signature");
    }
    if (!consumeNonce(nonce)) {
      return jsonProblem(400, "Invalid or expired nonce", "Request a fresh sign-in message and try again");
    }
    const host = req.headers.get("x-forwarded-host")?.split(",")[0].trim() || req.headers.get("host") || "localhost:3000";
    const message =
      typeof body.message === "string"
        ? body.message
        : buildSignInMessage({
            address: addr.address,
            chainId,
            nonce,
            issuedAt: new Date().toISOString(),
            expiresAt: new Date().toISOString(),
            host,
          });
    if (!message.includes(`Nonce: ${nonce}`)) {
      return jsonProblem(400, "Invalid message", "The signed message does not contain the issued nonce");
    }
    try {
      const valid = await verifyMessage({
        address: addr.address as `0x${string}`,
        message,
        signature: signature as `0x${string}`,
      });
      if (!valid) return jsonProblem(401, "Invalid signature", "The wallet signature does not match the address");
      simulated = false;
    } catch {
      return jsonProblem(401, "Invalid signature", "The signature could not be verified");
    }
  }

  const legacySession = connectWallet(addr.address, chainId, provider, simulated);
  const { token } = createSessionToken({ address: addr.address, chainId, provider, simulated });
  const res = NextResponse.json(
    {
      ok: true,
      wallet: {
        id: legacySession.id,
        address: addr.address,
        chainId,
        provider,
        simulated,
        connectedAt: legacySession.connectedAt,
        expiresAt: legacySession.expiresAt,
      },
      balanceEth: db.demoBalanceEth,
      simulated,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.headers.append("Set-Cookie", sessionCookie(req, token));
  return res;
}

export async function DELETE(req: Request) {
  disconnectWallet();
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.headers.append("Set-Cookie", sessionCookie(req, "", 0));
  return res;
}
