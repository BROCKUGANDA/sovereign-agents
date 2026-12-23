#!/usr/bin/env node
/**
 * Extracts compiled ABI + creation bytecode from contracts/out (forge build)
 * into src/lib/chain/artifacts.json so the server can deploy the contract
 * suite at runtime (first boot / devnet bootstrap) and decode events.
 *
 * Usage: node scripts/export-artifacts.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "contracts", "out");
const target = path.join(root, "src", "lib", "chain", "artifacts.json");

const CONTRACTS = [
  "AgentIdentityNFT",
  "AgentIdentityNFTV2",
  "AgentAssetCollection",
  "AgentMarketplace",
  "AgentAuction",
  "AgentLicenseRegistry",
  "AgentDelegationRegistry",
  "PlatformFeeManager",
];

const artifacts = {};
for (const name of CONTRACTS) {
  const file = path.join(outDir, `${name}.sol`, `${name}.json`);
  if (!fs.existsSync(file)) {
    console.error(`Missing artifact: ${file} — run \`forge build\` in contracts/ first`);
    process.exit(1);
  }
  const json = JSON.parse(fs.readFileSync(file, "utf-8"));
  artifacts[name] = {
    abi: json.abi,
    bytecode: json.bytecode.object,
  };
}

fs.writeFileSync(target, JSON.stringify(artifacts));
console.log(`Wrote ${Object.keys(artifacts).length} contract artifacts to ${path.relative(root, target)}`);
