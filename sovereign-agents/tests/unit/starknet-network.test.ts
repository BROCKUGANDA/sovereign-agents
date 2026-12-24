import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { CAIRO_NETWORKS, EVM_NETWORKS, NETWORKS, networkByKey } from "../../src/lib/networks";
import { rpcUrlForNetwork } from "../../src/lib/markets";
import * as rpcNetworkRoute from "../../src/app/api/rpc/[network]/route";

const prevKey = process.env.ALCHEMY_API_KEY;
const prevOverride = process.env.RPC_URL_STARKNET_SEPOLIA;

beforeEach(() => {
  process.env.ALCHEMY_API_KEY = "test-alchemy-key";
  delete process.env.RPC_URL_STARKNET_SEPOLIA;
});

afterEach(() => {
  if (prevKey === undefined) delete process.env.ALCHEMY_API_KEY;
  else process.env.ALCHEMY_API_KEY = prevKey;
  if (prevOverride === undefined) delete process.env.RPC_URL_STARKNET_SEPOLIA;
  else process.env.RPC_URL_STARKNET_SEPOLIA = prevOverride;
});

describe("Starknet network registry", () => {
  test("registers Starknet mainnet and Sepolia as Cairo VM networks with logos", () => {
    const main = networkByKey("starknet");
    const sep = networkByKey("starknet-sepolia");
    expect(main).toBeTruthy();
    expect(sep).toBeTruthy();
    expect(main!.vm).toBe("cairo");
    expect(sep!.vm).toBe("cairo");
    expect(main!.chainLabel).toBe("SN_MAIN");
    expect(sep!.chainLabel).toBe("SN_SEPOLIA");
    expect(main!.chainId).toBe("0x534e5f4d41494e");
    expect(sep!.chainId).toBe("0x534e5f5345504f4c4941");
    expect(main!.logo).toBe("/logos/starknet.svg");
    expect(sep!.logo).toBe("/logos/starknet.svg");
    expect(main!.deployTarget).toBe(false);
    expect(sep!.deployTarget).toBe(false);
    expect(CAIRO_NETWORKS.map((n) => n.key)).toEqual(["starknet", "starknet-sepolia"]);
    expect(EVM_NETWORKS.some((n) => n.vm === "cairo")).toBe(false);
    expect(NETWORKS.length).toBe(11);
  });

  test("builds Alchemy Starknet RPC URLs and honors per-network overrides", () => {
    expect(rpcUrlForNetwork("starknet-sepolia")).toBe("https://starknet-sepolia.g.alchemy.com/starknet/version/rpc/v0_10/test-alchemy-key");
    expect(rpcUrlForNetwork("starknet")).toBe("https://starknet-mainnet.g.alchemy.com/starknet/version/rpc/v0_10/test-alchemy-key");
    process.env.RPC_URL_STARKNET_SEPOLIA = "https://example.invalid/starknet";
    expect(rpcUrlForNetwork("starknet-sepolia")).toBe("https://example.invalid/starknet");
  });

  test("RPC proxy exposes Starknet read methods and rejects EVM methods on Cairo networks", async () => {
    const P = { params: Promise.resolve({ network: "starknet-sepolia" }) };
    const get = await rpcNetworkRoute.GET(new Request("http://localhost:3000/api/rpc/starknet-sepolia"), P);
    expect(get.status).toBe(200);
    const info = await get.json();
    expect(info.vm).toBe("cairo");
    expect(info.chainLabel).toBe("SN_SEPOLIA");
    expect(info.rpc).toBe("configured");
    expect(info.methods).toBeGreaterThan(5);

    const reject = await rpcNetworkRoute.POST(
      new Request("http://localhost:3000/api/rpc/starknet-sepolia", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
      }),
      P
    );
    expect(reject.status).toBe(403);
    await reject.text();
  });
});
