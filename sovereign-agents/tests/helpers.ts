import { expect } from "bun:test";
import { privateKeyToAccount } from "viem/accounts";
import * as walletConnect from "../src/app/api/wallet/connect/route";
import * as walletNonce from "../src/app/api/wallet/nonce/route";
import * as db from "../src/lib/db";

/**
 * Deterministic test wallets (public Anvil keys, no real value).
 * OWNER is the platform administrator + fixture owner in unit tests.
 */
export const OWNER_ACCOUNT = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
export const OTHER_ACCOUNT = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
export const THIRD_ACCOUNT = privateKeyToAccount("0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a");

export const OWNER = OWNER_ACCOUNT.address;
export const OTHER = OTHER_ACCOUNT.address;
export const THIRD = THIRD_ACCOUNT.address;

export function req(url: string, method = "GET", body?: unknown, cookie?: string) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (cookie) headers["cookie"] = cookie;
  const init: RequestInit = { method, headers };
  if (body !== undefined) init.body = typeof body === "string" ? body : JSON.stringify(body);
  return new Request("http://localhost:3000" + url, init);
}

export const P = (o: Record<string, string>) => ({ params: Promise.resolve(o) });

/**
 * Sign in a test wallet with a real EIP-191 signature over the SIWE-style
 * message returned by GET /api/wallet/nonce. Returns the session cookie.
 */
export async function loginWith(account: ReturnType<typeof privateKeyToAccount>, chainId = 31337): Promise<string> {
  const nonceRes = await walletNonce.GET(req(`/api/wallet/nonce?address=${account.address}&chainId=${chainId}`));
  expect(nonceRes.status).toBe(200);
  const { nonce, message } = (await nonceRes.json()) as { nonce: string; message: string };
  const signature = await account.signMessage({ message });
  const res = await walletConnect.POST(
    req("/api/wallet/connect", "POST", { address: account.address, chainId, provider: "devnet", nonce, message, signature })
  );
  expect(res.status).toBe(200);
  const cookie = res.headers.get("set-cookie");
  expect(cookie).toBeTruthy();
  await res.text();
  return cookie!.split(";")[0];
}

/**
 * Simulates the on-chain bootstrap: grants the seeded fixture to OWNER and
 * makes OWNER the administrator (mirrors what the devnet bootstrap does:
 * seeded tokens minted to the deployer wallet, SOVEREIGN_ADMIN_ADDRESS=owner).
 */
export function claimFixtureAsOwner() {
  db.db.adminAddress = OWNER;
  db.db.adminRoles = { [OWNER.toLowerCase()]: "owner" };
  for (const a of db.db.agents) {
    if (a.status !== "draft") a.owner = OWNER;
  }
  for (const l of db.db.listings) {
    if (l.status === "active") l.seller = OWNER;
  }
  for (const d of db.db.deployments) {
    const agent = db.db.agents.find((a) => a.id === d.agentId);
    if (agent) d.owner = agent.owner;
  }
}

export async function body(res: Response) {
  return JSON.parse(await res.text());
}
