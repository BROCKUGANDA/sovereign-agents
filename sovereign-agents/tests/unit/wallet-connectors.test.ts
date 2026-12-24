import { describe, expect, test } from "bun:test";
import {
  KNOWN_WALLETS,
  WALLET_INSTALL_URLS,
  connectorRdns,
  knownWalletFor,
  providerIdFor,
  providerLabel,
  resolveWalletOptions,
  type ConnectorLike,
} from "../../src/lib/chain/wallets";
import { walletConnectSchema } from "../../src/lib/schemas";
import { buildWagmiConfig, chainDefFor, ensureConnectorDiscovery } from "../../src/lib/chain/wagmi";
import { networkByKey } from "../../src/lib/networks";
import * as walletConnect from "../../src/app/api/wallet/connect/route";
import * as walletNonce from "../../src/app/api/wallet/nonce/route";
import { req, OWNER, OWNER_ACCOUNT, body } from "../helpers";

const BASE_CONNECTORS: ConnectorLike[] = [
  { id: "metaMaskSDK", type: "metaMask", name: "MetaMask" },
  { id: "coinbaseWalletSDK", type: "coinbaseWallet", name: "Coinbase Wallet" },
  { id: "baseAccount", type: "baseAccount", name: "Base Account" },
  {
    id: "io.rabby",
    type: "injected",
    name: "Rabby Wallet",
    icon: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
  },
  { id: "injected", type: "injected", name: "Injected" },
];

describe("wallet catalog", () => {
  test("every catalog entry has a logo file and (extension wallets) an install URL", () => {
    for (const w of KNOWN_WALLETS) {
      expect(w.icon).toMatch(/^\/wallets\/[a-z0-9-]+\.svg$/);
      expect(WALLET_INSTALL_URLS[w.id]).toBeDefined();
      expect(w.rdns.length > 0 || w.id === "walletconnect").toBe(true);
    }
  });

  test("resolveWalletOptions lists detected SDK wallets and announced extension wallets", () => {
    const opts = resolveWalletOptions(BASE_CONTAINERS_SAFE(), { hasInjected: true });
    const ids = opts.map((o) => o.id);
    // SDK-backed wallets
    for (const id of ["metamask", "coinbase", "base-account"]) expect(ids).toContain(id);
    // WalletConnect only when its connector is registered
    expect(ids).not.toContain("walletconnect");
    // Announced extension wallet
    const rabby = opts.find((o) => o.id === "rabby");
    expect(rabby?.detected).toBe(true);
    expect(rabby?.connector?.id).toBe("io.rabby");
    expect(rabby?.provider).toBe("eip6963:io.rabby");
    // Non-announced extension wallets are offered as install links
    const phantom = opts.find((o) => o.id === "phantom");
    expect(phantom?.detected).toBe(false);
    expect(phantom?.connector).toBeUndefined();
    expect(phantom?.installUrl).toContain("phantom.com");
    // Plain injected fallback is hidden when EIP-6963 wallets announced themselves
    expect(ids).not.toContain("injected");
  });

  test("plain injected fallback appears when no EIP-6963 wallet is announced", () => {
    const connectors: ConnectorLike[] = [{ id: "injected", type: "injected", name: "Injected" }];
    const opts = resolveWalletOptions(connectors, { hasInjected: true });
    expect(opts.filter((o) => o.detected).map((o) => o.id)).toEqual(["injected"]);
    expect(opts.find((o) => o.id === "injected")?.provider).toBe("injected");
    // Without window.ethereum there is no injectable wallet to offer
    const noInjected = resolveWalletOptions(connectors, { hasInjected: false });
    expect(noInjected.some((o) => o.detected)).toBe(false);
    expect(noInjected.every((o) => !o.detected && !!o.installUrl)).toBe(true);
  });

  test("unknown EIP-6963 wallets are listed by their announced name and rdns", () => {
    const connectors: ConnectorLike[] = [
      { id: "io.enkrypt", type: "injected", name: "Enkrypt", icon: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" },
    ];
    const opts = resolveWalletOptions(connectors, { hasInjected: true });
    const enkrypt = opts.find((o) => o.provider === "eip6963:io.enkrypt");
    expect(enkrypt?.name).toBe("Enkrypt");
    expect(enkrypt?.detected).toBe(true);
    // The catalog extension wallets are still offered as install links
    expect(opts.filter((o) => o.detected)).toHaveLength(1);
    expect(opts.some((o) => o.installUrl && !o.detected)).toBe(true);
  });

  test("WalletConnect connector is listed when registered", () => {
    const connectors: ConnectorLike[] = [...BASE_CONTAINERS_SAFE(), { id: "walletConnect", type: "walletConnect", name: "WalletConnect" }];
    const opts = resolveWalletOptions(connectors, { hasInjected: true });
    const wc = opts.find((o) => o.id === "walletconnect");
    expect(wc?.detected).toBe(true);
    expect(wc?.provider).toBe("walletconnect");
    expect(wc?.badge).toBe("qr");
  });

  test("devnet accounts are only offered when isDevnet is true", () => {
    expect(resolveWalletOptions(BASE_CONTAINERS_SAFE(), { hasInjected: true, isDevnet: false }).some((o) => o.address)).toBe(false);
    const withDevnet = resolveWalletOptions(BASE_CONTAINERS_SAFE(), { hasInjected: true, isDevnet: true });
    const dev = withDevnet.filter((o) => o.address);
    expect(dev.length).toBeGreaterThan(0);
    expect(dev[0].provider).toBe("devnet");
    expect(dev[0].badge).toBe("devnet");
  });

  test("EIP-6963 Coinbase extension takes precedence over the Coinbase SDK connector", () => {
    const connectors: ConnectorLike[] = [
      ...BASE_CONTAINERS_SAFE(),
      { id: "com.coinbase.wallet", type: "injected", name: "Coinbase Wallet" },
    ];
    const opts = resolveWalletOptions(connectors, { hasInjected: true });
    const cb = opts.find((o) => o.id === "coinbase");
    expect(cb?.connector?.type).toBe("injected");
    expect(cb?.connector?.id).toBe("com.coinbase.wallet");
    expect(cb?.provider).toBe("coinbase");
  });

  test("knownWalletFor resolves by connector id when rdns is absent", () => {
    expect(knownWalletFor({ id: "io.rabby", type: "injected", name: "Rabby" })?.id).toBe("rabby");
    expect(knownWalletFor({ id: "x", type: "metaMask", name: "MetaMask" })?.id).toBe("metamask");
    expect(knownWalletFor({ id: "x", type: "injected", name: "Some Wallet" })).toBeNull();
  });

  test("connectorRdns normalizes string and array rdns", () => {
    expect(connectorRdns({ id: "a", type: "injected", name: "A", rdns: "io.metamask" })).toEqual(["io.metamask"]);
    expect(connectorRdns({ id: "a", type: "injected", name: "A", rdns: ["io.metamask", "io.metamask.mobile"] })).toHaveLength(2);
    expect(connectorRdns({ id: "a", type: "injected", name: "A" })).toEqual([]);
  });

  test("providerIdFor and providerLabel map between connector and session provider ids", () => {
    const rabby = KNOWN_WALLETS.find((w) => w.id === "rabby")!;
    expect(providerIdFor(rabby, { id: "io.rabby", type: "injected", name: "Rabby" })).toBe("eip6963:io.rabby");
    const meta = KNOWN_WALLETS.find((w) => w.id === "metamask")!;
    expect(providerIdFor(meta)).toBe("metamask");
    expect(providerLabel("metamask")).toBe("MetaMask");
    expect(providerLabel("eip6963:io.rabby")).toBe("Rabby");
    expect(providerLabel("eip6963:com.some.wallet")).toBe("com.some.wallet");
    expect(providerLabel("browser")).toBe("Browser wallet");
    expect(providerLabel("devnet")).toBe("Devnet account");
    expect(providerLabel(null)).toBe("wallet");
  });
});

function BASE_CONTAINERS_SAFE(): ConnectorLike[] {
  return BASE_CONNECTORS.map((c) => ({ ...c }));
}

describe("wallet connect provider ids", () => {
  test("schema accepts the documented wallet families and rejects arbitrary providers", () => {
    const base = { address: OWNER, chainId: 31337, nonce: "abcdefgh", message: "x".repeat(30), signature: "0x1234" };
    for (const provider of ["browser", "devnet", "metamask", "coinbase", "base-account", "walletconnect", "eip6963", "injected", "eip6963:io.rabby"]) {
      expect(walletConnectSchema.safeParse({ ...base, provider }).success).toBe(true);
    }
    expect(walletConnectSchema.safeParse({ ...base, provider: "fantom" }).success).toBe(false);
    expect(walletConnectSchema.safeParse({ ...base, provider: "eip6963:<script>" }).success).toBe(false);
  });

  test("connect route records an eip6963 wallet provider with its rdns", async () => {
    const nonceRes = await walletNonce.GET(req(`/api/wallet/nonce?address=${OWNER}&chainId=31337`));
    expect(nonceRes.status).toBe(200);
    const { nonce, message } = (await body(nonceRes)) as { nonce: string; message: string };
    const signature = await OWNER_ACCOUNT.signMessage({ message });
    const res = await walletConnect.POST(
      req("/api/wallet/connect", "POST", {
        address: OWNER,
        chainId: 31337,
        provider: "eip6963:io.rabby",
        nonce,
        message,
        signature,
      })
    );
    expect(res.status).toBe(200);
    const j = await body(res);
    expect(j.wallet.provider).toBe("eip6963:io.rabby");
  });

  test("connect route records the metamask provider and defaults a missing provider to browser", async () => {
    const nonceRes = await walletNonce.GET(req(`/api/wallet/nonce?address=${OWNER}&chainId=31337`));
    const { nonce, message } = (await body(nonceRes)) as { nonce: string; message: string };
    const signature = await OWNER_ACCOUNT.signMessage({ message });
    const res = await walletConnect.POST(
      req("/api/wallet/connect", "POST", { address: OWNER, chainId: 31337, provider: "metamask", nonce, message, signature })
    );
    expect(res.status).toBe(200);
    const j = await body(res);
    expect(j.wallet.provider).toBe("metamask");

    // Missing provider defaults to "browser"
    const nonceRes2 = await walletNonce.GET(req(`/api/wallet/nonce?address=${OWNER}&chainId=31337`));
    const second = (await body(nonceRes2)) as { nonce: string; message: string };
    const sig2 = await OWNER_ACCOUNT.signMessage({ message: second.message });
    const res2 = await walletConnect.POST(
      req("/api/wallet/connect", "POST", { address: OWNER, chainId: 31337, nonce: second.nonce, message: second.message, signature: sig2 })
    );
    expect(res2.status).toBe(200);
    const j2 = await body(res2);
    expect(j2.wallet.provider).toBe("browser");
  });
});

describe("browser chain definitions for wallet connectors", () => {
  test("chainDefFor resolves the same-origin RPC proxy to an absolute URL in the browser", () => {
    const net = networkByKey("base-vibenet")!;
    expect(chainDefFor(net).rpcUrls.default.http[0]).toBe("/api/rpc/base-vibenet");
    const g = globalThis as unknown as { window?: unknown };
    const prev = g.window;
    g.window = { location: { origin: "https://agents.aiazimara.com" } };
    try {
      expect(chainDefFor(net).rpcUrls.default.http[0]).toBe("https://agents.aiazimara.com/api/rpc/base-vibenet");
      expect(chainDefFor(net).id).toBe(84538453);
      expect(chainDefFor(net).testnet).toBe(true);
    } finally {
      if (prev === undefined) delete g.window;
      else g.window = prev;
    }
  });

  test("ensureConnectorDiscovery rehydrates and is a no-op without EIP-6963 (non-browser)", async () => {
    const config = buildWagmiConfig();
    expect(() => ensureConnectorDiscovery(config)).not.toThrow();
    // The four browser connectors (MetaMask, Coinbase Wallet, Base Account, injected) are registered at build time.
    const types = config.connectors.map((c) => c.type);
    expect(types).toContain("metaMask");
    expect(types).toContain("coinbaseWallet");
    expect(types).toContain("baseAccount");
    expect(types).toContain("injected");
    // Calling it twice is idempotent.
    const before = config.connectors.length;
    ensureConnectorDiscovery(config);
    expect(config.connectors.length).toBe(before);
  });
});
