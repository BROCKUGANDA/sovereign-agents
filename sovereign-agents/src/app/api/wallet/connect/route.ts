import { NextResponse } from "next/server";
import { verifyMessage } from "viem";
import { connectWallet } from "@/lib/db";
import { jsonProblem, requireAddress } from "@/lib/api-utils";
import { parseWithSchema } from "@/lib/api-utils";
import { walletConnectSchema } from "@/lib/schemas";
import { buildSignInMessage, consumeNonceShared, createSessionToken, sessionCookie } from "@/lib/session";
import { getPublicClient } from "@/lib/chain/server";

export const dynamic = "force-dynamic";

/**
 * Wallets that can sign a message: the wagmi browser connectors
 * (MetaMask, Coinbase Wallet, Base Account, WalletConnect, EIP-6963 wallets,
 * plain injected wallets) and the Anvil devnet account connector.
 * EIP-6963 wallets are recorded as `eip6963:<reverse-dns>` (e.g. eip6963:io.rabby).
 */
const PROVIDERS = ["browser", "devnet", "metamask", "coinbase", "base-account", "walletconnect", "eip6963", "injected"] as const;

function normalizeProvider(input: unknown): string {
  if (typeof input !== "string") return "browser";
  const raw = input.trim().toLowerCase();
  const [family, ...rest] = raw.split(":");
  if (!(PROVIDERS as readonly string[]).includes(family)) return "browser";
  const scope = rest.join(":").replace(/[^a-z0-9.-]/g, "");
  return scope && family === "eip6963" ? `${family}:${scope}` : family;
}

/**
 * Verify an EIP-191 signature for an EOA or a smart contract account.
 *  - Pure ECDSA recovery works for every EOA and needs no network.
 *  - For smart accounts (Base Account / Coinbase Smart Wallet, ERC-1271 or an
 *    undeployed ERC-6492 account) the signature is verified through
 *    `publicClient.verifyMessage` when an RPC is configured.
 */
async function verifySignature(address: `0x${string}`, message: string, signature: `0x${string}`): Promise<boolean> {
  try {
    if (await verifyMessage({ address, message, signature })) return true;
  } catch {
    /* fall through to the on-chain verifier */
  }
  const client = getPublicClient();
  if (!client) return false;
  try {
    return await client.verifyMessage({ address, message, signature });
  } catch {
    return false;
  }
}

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
  const provider = normalizeProvider(body.provider);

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
  const valid = await verifySignature(addr.address as `0x${string}`, message, signature as `0x${string}`);
  if (!valid) return jsonProblem(401, "Invalid signature", "The wallet signature does not match the address");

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
