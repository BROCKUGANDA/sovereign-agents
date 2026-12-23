"use client";

/**
 * EIP-1193 provider backed by a local Anvil devnet private key.
 *
 * Lets the browser sign real messages and transactions on the devnet without
 * a wallet extension. Keys are the public Anvil defaults (no real value) and
 * this provider is only created when the deployment chain id is 31337.
 */
import { createPublicClient, createWalletClient, defineChain, http, numberToHex } from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { devnetAccountByAddress } from "./devnet";
import { PUBLIC_CHAIN } from "./public-config";

type Listener = (...args: unknown[]) => void;

export interface Eip1193Provider {
  isSovereignDevnet?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on: (event: string, listener: Listener) => void;
  removeListener: (event: string, listener: Listener) => void;
}

const DEVNET_CHAIN = defineChain({
  id: PUBLIC_CHAIN.chainId,
  name: PUBLIC_CHAIN.name,
  nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [PUBLIC_CHAIN.rpcUrl] } },
  testnet: true,
});

const cache = new Map<string, { account: PrivateKeyAccount; provider: Eip1193Provider }>();

export function createDevnetProvider(address: string): Eip1193Provider | null {
  const entry = devnetAccountByAddress(address);
  if (!entry) return null;
  const cached = cache.get(entry.address.toLowerCase());
  if (cached) return cached.provider;

  const account = privateKeyToAccount(entry.privateKey as `0x${string}`);
  const transport = http(PUBLIC_CHAIN.rpcUrl);
  const wallet = createWalletClient({ account, chain: DEVNET_CHAIN, transport });
  const reader = createPublicClient({ chain: DEVNET_CHAIN, transport });

  const listeners: Record<string, Set<Listener>> = {};

  const provider: Eip1193Provider = {
    isSovereignDevnet: true,
    async request({ method, params }) {
      switch (method) {
        case "eth_requestAccounts":
        case "eth_accounts":
          return [account.address];
        case "eth_chainId":
          return numberToHex(PUBLIC_CHAIN.chainId);
        case "net_version":
          return String(PUBLIC_CHAIN.chainId);
        case "eth_blockNumber":
          return numberToHex(await reader.getBlockNumber());
        case "personal_sign": {
          // params: [message, address]
          const message = params?.[0];
          if (typeof message !== "string") throw new Error("personal_sign requires a message");
          return account.signMessage({
            message: message.startsWith("0x") ? { raw: message as `0x${string}` } : message,
          });
        }
        case "eth_signTypedData_v4": {
          const raw = params?.[1];
          if (typeof raw !== "string") throw new Error("eth_signTypedData_v4 requires a JSON payload");
          const payload = JSON.parse(raw) as {
            types: Record<string, { name: string; type: string }[]>;
            primaryType: string;
            domain: Record<string, unknown>;
            message: Record<string, unknown>;
          };
          const types = { ...payload.types };
          delete types.EIP712Domain;
          return account.signTypedData({
            domain: payload.domain,
            types,
            primaryType: payload.primaryType,
            message: payload.message,
          } as Parameters<typeof account.signTypedData>[0]);
        }
        case "eth_sendTransaction": {
          const tx = (params?.[0] ?? {}) as {
            to?: `0x${string}`;
            data?: `0x${string}`;
            value?: `0x${string}`;
            gas?: `0x${string}`;
          };
          return wallet.sendTransaction({
            account,
            chain: DEVNET_CHAIN,
            to: tx.to,
            data: tx.data,
            value: tx.value ? BigInt(tx.value) : undefined,
            gas: tx.gas ? BigInt(tx.gas) : undefined,
          });
        }
        case "wallet_requestPermissions":
        case "wallet_getPermissions":
          return [{ parentCapability: "eth_accounts" }];
        case "wallet_revokePermissions":
        case "wallet_switchEthereumChain":
        case "wallet_addEthereumChain":
          return null;
        default:
          throw new Error(`Devnet provider does not support method: ${method}`);
      }
    },
    on(event, listener) {
      (listeners[event] ??= new Set()).add(listener);
    },
    removeListener(event, listener) {
      listeners[event]?.delete(listener);
    },
  };

  cache.set(entry.address.toLowerCase(), { account, provider });
  return provider;
}
