/**
 * Server-side market data for the multichain layer:
 *
 *  - Alchemy JSON-RPC endpoints for every registry network (key: ALCHEMY_API_KEY)
 *  - Live token prices from CoinGecko (primary) with the Alchemy Prices API as
 *    a fallback. Values are cached in memory and Redis; nothing is hard-coded.
 *  - Live per-network status (chain id, block height, gas price) read from RPC.
 *
 * Nothing here fabricates a number: when a provider is unreachable the quote
 * is null and the source/error is reported.
 */
import { NETWORKS, networkByKey, type NetworkDef } from "@/lib/networks";
import { cacheGet, cacheSet } from "@/lib/redis";

const g = globalThis as unknown as {
  __SA_PRICES__?: { at: number; data: PriceMap };
  __SA_NETSTATUS__?: { at: number; data: Record<string, NetworkStatus> };
  __SA_PRICES_INFLIGHT__?: Promise<PriceMap> | null;
  __SA_NETSTATUS_INFLIGHT__?: Promise<Record<string, NetworkStatus>> | null;
};

const PRICE_TTL_MS = 60_000;
const STATUS_TTL_MS = 20_000;
const PRICE_CACHE_KEY = "markets:prices:v2";
const STATUS_CACHE_KEY = "markets:networks:v2";

export function alchemyKey(): string | null {
  const key = process.env.ALCHEMY_API_KEY?.trim();
  return key ? key : null;
}

/** Optional per-network RPC override env var name, e.g. RPC_URL_BASE_SEPOLIA. */
export function rpcOverrideVar(key: string): string {
  return `RPC_URL_${key.toUpperCase().replace(/-/g, "_")}`;
}

/** JSON-RPC URL for a network: explicit override, public RPC, local devnet, or Alchemy host. */
export function rpcUrlForNetwork(key: string): string | null {
  const net = networkByKey(key);
  if (!net) return null;
  const override = process.env[rpcOverrideVar(key)]?.trim();
  if (override && override.startsWith("http")) return override;
  if (net.vm === "cairo") {
    const k = alchemyKey();
    if (!k || !net.alchemyHost) return null;
    const version = process.env.STARKNET_RPC_VERSION?.trim() || "v0_10";
    return `https://${net.alchemyHost}.g.alchemy.com/starknet/version/rpc/${version}/${k}`;
  }
  if (net.publicRpc) return net.publicRpc;
  if (!net.alchemyHost) {
    if (net.key === "devnet") {
      // The local devnet node only exists when the deployment's primary chain is the devnet;
      // in external mode RPC_URL points at another network and must not be used for devnet.
      const primaryId = Number(process.env.CHAIN_ID ?? process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337);
      if (primaryId !== 31337) return null;
    }
    const url = process.env.RPC_URL || process.env.NEXT_PUBLIC_RPC_URL;
    // The browser-facing default `/api/rpc` is not a node URL; server code needs the real RPC.
    if (url && url.startsWith("http")) return url;
    return "http://127.0.0.1:8545";
  }
  const k = alchemyKey();
  return k ? `https://${net.alchemyHost}.g.alchemy.com/v2/${k}` : null;
}

export function networkRpcSource(net: NetworkDef): "alchemy" | "public" | "local" | "unconfigured" {
  if (process.env[rpcOverrideVar(net.key)]?.trim()) return "local";
  if (net.publicRpc) return "public";
  if (net.alchemyHost) return alchemyKey() ? "alchemy" : "unconfigured";
  return rpcUrlForNetwork(net.key) ? "local" : "unconfigured";
}

/* ── prices ─────────────────────────────────────────── */

export interface PriceQuote {
  usd: number | null;
  change24h?: number | null;
  updatedAt?: string | null;
}

export interface PriceMap {
  ethereum: PriceQuote;
  "polygon-ecosystem-token": PriceQuote;
  starknet: PriceQuote;
  source: string;
  fetchedAt: string;
  error?: string;
}

const EMPTY_PRICES: PriceMap = {
  ethereum: { usd: null },
  "polygon-ecosystem-token": { usd: null },
  starknet: { usd: null },
  source: "unavailable",
  fetchedAt: new Date(0).toISOString(),
};

async function fetchJson(url: string, timeoutMs = 8000): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "sovereign-agents/3.0" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchCoinGecko(): Promise<PriceMap | null> {
  try {
    const url =
      "https://api.coingecko.com/api/v3/simple/price?ids=ethereum,polygon-ecosystem-token,starknet&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true";
    const j = (await fetchJson(url)) as Record<string, { usd?: number; usd_24h_change?: number; last_updated_at?: number }>;
    const eth = j.ethereum;
    const pol = j["polygon-ecosystem-token"];
    const strk = j.starknet;
    if (!eth || typeof eth.usd !== "number") return null;
    return {
      ethereum: {
        usd: eth.usd,
        change24h: typeof eth.usd_24h_change === "number" ? Math.round(eth.usd_24h_change * 100) / 100 : null,
        updatedAt: eth.last_updated_at ? new Date(eth.last_updated_at * 1000).toISOString() : new Date().toISOString(),
      },
      "polygon-ecosystem-token": {
        usd: pol && typeof pol.usd === "number" ? pol.usd : null,
        change24h: pol && typeof pol.usd_24h_change === "number" ? Math.round(pol.usd_24h_change * 100) / 100 : null,
        updatedAt: pol?.last_updated_at ? new Date(pol.last_updated_at * 1000).toISOString() : new Date().toISOString(),
      },
      starknet: {
        usd: strk && typeof strk.usd === "number" ? strk.usd : null,
        change24h: strk && typeof strk.usd_24h_change === "number" ? Math.round(strk.usd_24h_change * 100) / 100 : null,
        updatedAt: strk?.last_updated_at ? new Date(strk.last_updated_at * 1000).toISOString() : new Date().toISOString(),
      },
      source: "coingecko",
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

async function fetchAlchemyPrices(): Promise<PriceMap | null> {
  const key = alchemyKey();
  if (!key) return null;
  try {
    const url = `https://api.g.alchemy.com/prices/v1/${key}/tokens/by-symbol?symbols=ETH&symbols=POL&symbols=STRK`;
    const j = (await fetchJson(url)) as { data?: { symbol: string; prices?: { currency: string; value: string; lastUpdatedAt?: string }[] }[] };
    const find = (sym: string) =>
      j.data?.find((d) => d.symbol.toUpperCase() === sym)?.prices?.find((p) => p.currency === "usd");
    const eth = find("ETH");
    const pol = find("POL");
    const strk = find("STRK");
    if (!eth || typeof Number(eth.value) !== "number") return null;
    const now = new Date().toISOString();
    return {
      ethereum: { usd: Number(eth.value), change24h: null, updatedAt: eth.lastUpdatedAt ?? now },
      "polygon-ecosystem-token": pol ? { usd: Number(pol.value), change24h: null, updatedAt: pol.lastUpdatedAt ?? now } : { usd: null },
      starknet: strk ? { usd: Number(strk.value), change24h: null, updatedAt: strk.lastUpdatedAt ?? now } : { usd: null },
      source: "alchemy-prices",
      fetchedAt: now,
    };
  } catch {
    return null;
  }
}

/** Live USD prices (CoinGecko primary, Alchemy Prices API fallback), cached 60s. */
export async function getPrices(force = false): Promise<PriceMap> {
  const now = Date.now();
  if (!force && g.__SA_PRICES__ && now - g.__SA_PRICES__.at < PRICE_TTL_MS) return g.__SA_PRICES__.data;
  if (!force && g.__SA_PRICES_INFLIGHT__) return g.__SA_PRICES_INFLIGHT__;
  g.__SA_PRICES_INFLIGHT__ = (async () => {
    if (!force) {
      const cached = await cacheGet<PriceMap>(PRICE_CACHE_KEY).catch(() => null);
      if (cached && now - new Date(cached.fetchedAt).getTime() < PRICE_TTL_MS) {
        g.__SA_PRICES__ = { at: now, data: cached };
        return cached;
      }
    }
    let data = await fetchCoinGecko();
    if (!data) data = await fetchAlchemyPrices();
    if (!data) {
      const stale = g.__SA_PRICES__?.data ?? EMPTY_PRICES;
      return { ...stale, error: "Price providers unavailable", source: stale.source };
    }
    g.__SA_PRICES__ = { at: now, data };
    void cacheSet(PRICE_CACHE_KEY, data, 120).catch(() => {});
    return data;
  })();
  try {
    return await g.__SA_PRICES_INFLIGHT__;
  } finally {
    g.__SA_PRICES_INFLIGHT__ = null;
  }
}

/* ── network status ────────────────────────────────── */

export interface NetworkStatus {
  key: string;
  chainId: number | string;
  ok: boolean;
  blockNumber: number | null;
  gasGwei: number | null;
  latencyMs: number | null;
  source: "alchemy" | "public" | "local" | "unconfigured";
  error?: string;
  checkedAt: string;
}

/** Starknet (Cairo VM) status probe: chain id felt + block number via Starknet JSON-RPC. */
async function probeStarknet(net: NetworkDef): Promise<NetworkStatus> {
  const url = rpcUrlForNetwork(net.key);
  const source = networkRpcSource(net);
  const checkedAt = new Date().toISOString();
  if (!url) {
    return { key: net.key, chainId: net.chainId, ok: false, blockNumber: null, gasGwei: null, latencyMs: null, source, error: "RPC endpoint not configured", checkedAt };
  }
  const started = Date.now();
  try {
    const call = async (method: string) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: [] }),
        signal: AbortSignal.timeout(8000),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { result?: unknown; error?: { message?: string } };
      if (json.error) throw new Error(json.error.message ?? `${method} failed`);
      return json.result;
    };
    const [chainIdResult, blockResult] = await Promise.all([call("starknet_chainId"), call("starknet_blockNumber")]);
    const chain = typeof chainIdResult === "string" ? chainIdResult.toLowerCase() : "";
    if (!chain) throw new Error("no chain id");
    if (chain !== String(net.chainId).toLowerCase()) {
      throw new Error(`chain id mismatch: RPC answered ${chain}, expected ${net.chainId}`);
    }
    let blockNumber: number | null = null;
    if (typeof blockResult === "number") blockNumber = blockResult;
    else if (typeof blockResult === "string") {
      const parsed = blockResult.startsWith("0x") ? parseInt(blockResult, 16) : Number(blockResult);
      blockNumber = Number.isFinite(parsed) ? parsed : null;
    }
    return {
      key: net.key,
      chainId: net.chainId,
      ok: true,
      blockNumber,
      gasGwei: null,
      latencyMs: Date.now() - started,
      source,
      checkedAt,
    };
  } catch (e) {
    return {
      key: net.key,
      chainId: net.chainId,
      ok: false,
      blockNumber: null,
      gasGwei: null,
      latencyMs: Date.now() - started,
      source,
      error: e instanceof Error ? e.message : String(e),
      checkedAt,
    };
  }
}

async function probeNetwork(net: NetworkDef): Promise<NetworkStatus> {
  if (net.vm === "cairo") return probeStarknet(net);
  const url = rpcUrlForNetwork(net.key);
  const source = networkRpcSource(net);
  const checkedAt = new Date().toISOString();
  if (!url) {
    return { key: net.key, chainId: net.chainId, ok: false, blockNumber: null, gasGwei: null, latencyMs: null, source, error: "RPC endpoint not configured", checkedAt };
  }
  const started = Date.now();
  try {
    const body = [
      { jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] },
      { jsonrpc: "2.0", id: 2, method: "eth_blockNumber", params: [] },
      { jsonrpc: "2.0", id: 3, method: "eth_gasPrice", params: [] },
    ];
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = (await res.json()) as { id: number; result?: string; error?: { message?: string } }[];
    const byId = new Map((Array.isArray(json) ? json : [json]).map((r) => [r.id, r]));
    const chainHex = byId.get(1)?.result;
    const blockHex = byId.get(2)?.result;
    const gasHex = byId.get(3)?.result;
    const chain = chainHex ? parseInt(chainHex, 16) : null;
    if (chain === null) throw new Error(byId.get(1)?.error?.message ?? "no chain id");
    if (chain !== net.chainId) throw new Error(`chain id mismatch: RPC answered ${chain}, expected ${net.chainId}`);
    return {
      key: net.key,
      chainId: chain,
      ok: true,
      blockNumber: blockHex ? parseInt(blockHex, 16) : null,
      gasGwei: gasHex ? Number(parseInt(gasHex, 16)) / 1e9 : null,
      latencyMs: Date.now() - started,
      source,
      checkedAt,
    };
  } catch (e) {
    return {
      key: net.key,
      chainId: net.chainId,
      ok: false,
      blockNumber: null,
      gasGwei: null,
      latencyMs: Date.now() - started,
      source,
      error: e instanceof Error ? e.message : String(e),
      checkedAt,
    };
  }
}

/** Live RPC status for every registry network (parallel, cached 20s). */
export async function getNetworkStatuses(force = false): Promise<Record<string, NetworkStatus>> {
  const now = Date.now();
  if (!force && g.__SA_NETSTATUS__ && now - g.__SA_NETSTATUS__.at < STATUS_TTL_MS) return g.__SA_NETSTATUS__.data;
  if (!force && g.__SA_NETSTATUS_INFLIGHT__) return g.__SA_NETSTATUS_INFLIGHT__;
  g.__SA_NETSTATUS_INFLIGHT__ = (async () => {
    if (!force) {
      const cached = await cacheGet<Record<string, NetworkStatus>>(STATUS_CACHE_KEY).catch(() => null);
      if (cached && Object.values(cached).every((s) => now - new Date(s.checkedAt).getTime() < STATUS_TTL_MS)) {
        g.__SA_NETSTATUS__ = { at: now, data: cached };
        return cached;
      }
    }
    const results = await Promise.all(NETWORKS.map((n) => probeNetwork(n)));
    const data: Record<string, NetworkStatus> = {};
    for (const r of results) data[r.key] = r;
    g.__SA_NETSTATUS__ = { at: now, data };
    void cacheSet(STATUS_CACHE_KEY, data, 60).catch(() => {});
    return data;
  })();
  try {
    return await g.__SA_NETSTATUS_INFLIGHT__;
  } finally {
    g.__SA_NETSTATUS_INFLIGHT__ = null;
  }
}
