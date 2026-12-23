import { NextResponse } from "next/server";
import { verifyMessage } from "viem";
import { connectWallet } from "@/lib/db";
import { jsonProblem, requireAddress } from "@/lib/api-utils";
import { parseWithSchema } from "@/lib/api-utils";
import { walletConnectSchema } from "@/lib/schemas";
import { buildSignInMessage, consumeNonceShared, createSessionToken, sessionCookie } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Wallets that can sign a message: injected browser wallets and the Anvil devnet account connector. */
const PROVIDERS = ["browser", "devnet"] as const;

/**
 * Create a wallet session.
 *
 * Every connection must be proved by an EIP-191 signature over the SIWE-style
 * message returned by GET /api/wallet/nonce. The nonce is single-use.
 * No unverified/simulated provider is accepted.
 *
 * The session is returned as an HttpOnly, SameSite=Lax, HMAC-signed cookie.
 */
export async function POST(req: Request) {
  const parsed = await parseWithSchema(req, walletConnectSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.body;
  const addr = requireAddress(body.address);
  if (!addr.ok) return addr.response;

  const chainId = typeof body.chainId === "number" ? body.chainId : 0;
  if (!Number.isFinite(chainId) || chainId <= 0) {
    return jsonProblem(400, "Invalid chain", "chainId must be a positive integer");
  }
  const provider = typeof body.provider === "string" && (PROVIDERS as readonly string[]).includes(body.provider) ? body.provider : "browser";

  const nonce = body.nonce;
  const signature = body.signature;
  if (typeof nonce !== "string" || typeof signature !== "string" || !signature.startsWith("0x")) {
    return jsonProblem(400, "Signature required", `Wallet sign-in requires a nonce signature (provider: ${provider})`);
  }
  if (!(await consumeNonceShared(nonce))) {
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
  } catch {
    return jsonProblem(401, "Invalid signature", "The signature could not be verified");
  }

  const legacySession = connectWallet(addr.address, chainId, provider, false);
  const { token } = createSessionToken({ address: addr.address, chainId, provider, simulated: false });
  const res = NextResponse.json(
    {
      ok: true,
      wallet: {
        id: legacySession.id,
        address: addr.address,
        chainId,
        provider,
        connectedAt: legacySession.connectedAt,
        expiresAt: legacySession.expiresAt,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.headers.append("Set-Cookie", sessionCookie(req, token));
  return res;
}

export async function DELETE(req: Request) {
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  res.headers.append("Set-Cookie", sessionCookie(req, "", 0));
  return res;
}
