#!/usr/bin/env bun
/**
 * Deploys the Sovereign Agents contract suite to the configured RPC and
 * prints the deployment JSON. The Next.js server can also auto-deploy on
 * first boot (src/lib/chain/server.ts ensureChainReady).
 *
 * Usage:
 *   RPC_URL=http://127.0.0.1:8545 DEPLOYER_PRIVATE_KEY=0x... bun scripts/deploy-chain.ts
 *
 * Writes deploy output to stdout as JSON:
 *   { "chainId": 31337, "contracts": { "identity": "0x...", ... }, "deployer": "0x..." }
 */
import { privateKeyToAccount } from "viem/accounts";

const RPC_URL = process.env.RPC_URL || process.env.NEXT_PUBLIC_RPC_URL || "http://127.0.0.1:8545";
const PRIVATE_KEY = (process.env.DEPLOYER_PRIVATE_KEY ||
  // Public Anvil/Hardhat test key #0 (devnet only, no real value)
  "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80") as `0x${string}`;
process.env.RPC_URL = RPC_URL;
process.env.DEPLOYER_PRIVATE_KEY = PRIVATE_KEY;
process.env.CHAIN_ID = process.env.CHAIN_ID || "31337";
process.env.CHAIN_NAME = process.env.CHAIN_NAME || "Sovereign Devnet";

const { deploySuite } = await import("../src/lib/chain/server");

const account = privateKeyToAccount(PRIVATE_KEY);
const deployment = await deploySuite(account);
console.log(JSON.stringify(deployment, null, 2));
