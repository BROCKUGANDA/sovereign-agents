/**
 * Anvil devnet defaults (chain ID 31337).
 *
 * These keys are the public, well-known Anvil/Hardhat test accounts and
 * hold no real value. They are ONLY used when the app runs against a local
 * / hosted Anvil devnet (`NEXT_PUBLIC_CHAIN_ID=31337`), never on a public
 * network. The devnet wallet connector signs transactions in the browser with
 * these keys so the full on-chain flow can be exercised without a browser
 * extension.
 */
export const DEVNET_ACCOUNTS = [
  {
    id: "devnet-0",
    label: "Devnet account #0 · Operator",
    address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
    privateKey: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  },
  {
    id: "devnet-1",
    label: "Devnet account #1 · Collector",
    address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    privateKey: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  },
  {
    id: "devnet-2",
    label: "Devnet account #2 · Creator",
    address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
    privateKey: "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  },
] as const;

export const DEVNET_PRIVATE_KEYS: Record<string, `0x${string}`> = Object.fromEntries(
  DEVNET_ACCOUNTS.map((a) => [a.address.toLowerCase(), a.privateKey])
);

export function devnetAccountByAddress(address: string | null | undefined) {
  if (!address) return null;
  return DEVNET_ACCOUNTS.find((a) => a.address.toLowerCase() === address.toLowerCase()) ?? null;
}

/** The well-known Anvil deployer key used by the server when DEPLOYER_PRIVATE_KEY is not set on a devnet. */
export const DEFAULT_DEVNET_DEPLOYER_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
export const DEFAULT_DEVNET_DEPLOYER_ADDRESS = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
