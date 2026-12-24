import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { DEPLOY_TARGETS, EVM_NETWORKS, NETWORKS, networkByChainId, networkByKey } from "../../src/lib/networks";
import { networkRpcSource, rpcUrlForNetwork } from "../../src/lib/markets";
import { getNetworkCtx } from "../../src/lib/chain/server";
import * as rpcNetworkRoute from "../../src/app/api/rpc/[network]/route";
import { OWNER, OWNER_ACCOUNT } from "../helpers";

const prevKey = process.env.ALCHEMY_API_KEY;
const prevOverride = process.env.RPC_URL_BASE_VIBENET;

beforeEach(() => {
  process.env.ALCHEMY_API_KEY = "test-alchemy-key";
  delete process.env.RPC_URL_BASE_VIBENET;
});

afterEach(() => {
  if (prevKey === undefined) delete process.env.ALCHEMY_API_KEY;
  else process.env.ALCHEMY_API_KEY = prevKey;
  if (prevOverride === undefined) delete process.env.RPC_URL_BASE_VIBENET;
  else process.env.RPC_URL_BASE_VIBENET = prevOverride;
});

describe("Base Vibenet network registry entry", () => {
  test("registers Base Vibenet as an EVM preview network with its public RPC, WS, explorer and faucet", () => {
    const net = networkByKey("base-vibenet");
    expect(net).toBeTruthy();
    expect(net!.chainId).toBe(84538453);
    expect(net!.vm).toBeUndefined();
    expect(net!.name).toBe("Base Vibenet");
    expect(net!.shortName).toBe("Vibenet");
    expect(net!.symbol).toBe("ETH");
    expect(net!.alchemyHost).toBeNull();
    expect(net!.publicRpc).toBe("https://rpc.vibes.base.org");
    expect(net!.wsUrl).toBe("wss://rpc.vibes.base.org/ws");
    expect(net!.explorerUrl).toBe("https://chain.base.org/vibenet/explorer");
    expect(net!.faucetUrl).toBe("https://chain.base.org/vibenet/faucet");
    expect(net!.logo).toBe("/logos/base.svg");
    expect(net!.testnet).toBe(true);
    expect(net!.deployTarget).toBe(true);
    expect(networkByChainId(84538453)?.key).toBe("base-vibenet");
    expect(EVM_NETWORKS.some((n) => n.key === "base-vibenet")).toBe(true);
    expect(DEPLOY_TARGETS.some((n) => n.key === "base-vibenet")).toBe(true);
    expect(NETWORKS.length).toBe(12);
  });

  test("resolves the public RPC (no Alchemy key needed) and honours the per-network override", () => {
    expect(rpcUrlForNetwork("base-vibenet")).toBe("https://rpc.vibes.base.org");
    expect(networkRpcSource(networkByKey("base-vibenet")!)).toBe("public");
    delete process.env.ALCHEMY_API_KEY;
    expect(rpcUrlForNetwork("base-vibenet")).toBe("https://rpc.vibes.base.org");
    process.env.RPC_URL_BASE_VIBENET = "https://example.invalid/vibenet";
    expect(rpcUrlForNetwork("base-vibenet")).toBe("https://example.invalid/vibenet");
    expect(networkRpcSource(networkByKey("base-vibenet")!)).toBe("local");
  });

  test("getNetworkCtx builds a chain context for Base Vibenet", () => {
    const ctx = getNetworkCtx("base-vibenet");
    expect(ctx).toEqual({
      chainId: 84538453,
      name: "Base Vibenet",
      rpcUrl: "https://rpc.vibes.base.org",
      explorerUrl: "https://chain.base.org/vibenet/explorer",
      symbol: "ETH",
    });
  });

  test("RPC proxy exposes /api/rpc/base-vibenet and rejects signing methods", async () => {
    const P = { params: Promise.resolve({ network: "base-vibenet" }) };
    const get = await rpcNetworkRoute.GET(new Request("http://localhost:3000/api/rpc/base-vibenet"), P);
    expect(get.status).toBe(200);
    const info = await get.json();
    expect(info.network).toBe("base-vibenet");
    expect(info.chainId).toBe(84538453);
    expect(info.rpc).toBe("configured");

    const reject = await rpcNetworkRoute.POST(
      new Request("http://localhost:3000/api/rpc/base-vibenet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_sendTransaction", params: [] }),
      }),
      P
    );
    expect(reject.status).toBe(403);
    await reject.text();
  });
});

describe("external primary chain (Base Vibenet) and non-Alchemy networks", () => {
  const ENV = ["CHAIN_ID", "NEXT_PUBLIC_CHAIN_ID", "RPC_URL", "NEXT_PUBLIC_RPC_URL"];
  const saved: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const k of ENV) saved[k] = process.env[k];
    process.env.CHAIN_ID = "84538453";
    process.env.NEXT_PUBLIC_CHAIN_ID = "84538453";
    process.env.RPC_URL = "https://rpc.vibes.base.org";
    process.env.NEXT_PUBLIC_RPC_URL = "/api/rpc";
  });

  afterEach(() => {
    for (const k of ENV) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  test("devnet has no RPC endpoint when the primary chain is not the devnet", () => {
    expect(rpcUrlForNetwork("devnet")).toBeNull();
    expect(getNetworkCtx("devnet")).toBeNull();
    expect(rpcUrlForNetwork("base-vibenet")).toBe("https://rpc.vibes.base.org");
    expect(getNetworkCtx("base-vibenet")?.chainId).toBe(84538453);
  });

  test("devnet resolves the local RPC when the primary chain is the devnet", () => {
    process.env.CHAIN_ID = "31337";
    process.env.NEXT_PUBLIC_CHAIN_ID = "31337";
    process.env.RPC_URL = "http://127.0.0.1:8545";
    expect(rpcUrlForNetwork("devnet")).toBe("http://127.0.0.1:8545");
    expect(getNetworkCtx("devnet")?.chainId).toBe(31337);
  });

  test("wallet balance route refuses a network with no RPC instead of reading another chain", async () => {
    const { resetDb } = await import("../../src/lib/db");
    const { loginWith } = await import("../helpers");
    const balanceRoute = await import("../../src/app/api/wallet/balance/route");
    resetDb();
    const cookie = await loginWith(OWNER_ACCOUNT);
    const res = await balanceRoute.GET(
      new Request("http://localhost:3000/api/wallet/balance?network=devnet", { headers: { cookie } })
    );
    expect(res.status).toBe(503);
    const j = await res.json();
    expect(j.chainOk).toBe(false);
    expect(j.balanceEth).toBeNull();
    expect(j.error).toContain("Sovereign Devnet");
  });

  test("wallet nfts route explains that a public-RPC network has no Alchemy NFT API", async () => {
    const nftsRoute = await import("../../src/app/api/wallet/nfts/route");
    const res = await nftsRoute.GET(
      new Request("http://localhost:3000/api/wallet/nfts?address=" + OWNER + "&network=base-vibenet")
    );
    expect(res.status).toBe(400);
    const j = await res.json();
    expect(j.detail).toContain("Alchemy NFT API");
    expect(j.detail).toContain("/api/rpc/base-vibenet");
  });
});
