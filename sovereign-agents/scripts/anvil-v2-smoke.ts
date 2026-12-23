/**
 * Real Anvil devnet smoke test for the V2 voucher mint path.
 *
 * Starts Anvil, deploys the V2 suite, bootstraps fixture identities through
 * signed vouchers, then prepares + submits a fresh genesis mint on-chain and
 * runs it through the same server verification used by POST /api/tx.
 *
 * Usage (from sovereign-agents/):
 *   ANVIL_BIN=<path-to-anvil> npx bun scripts/anvil-v2-smoke.ts
 * Requires RPC_URL/CHAIN_ID/DEPLOYER_PRIVATE_KEY for the local devnet (public
 * Anvil test key only).
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const PORT = 8546;
const RPC = `http://127.0.0.1:${PORT}`;
const ANVIL_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sovereign-anvil-smoke-"));
  process.env.SOVEREIGN_DATA_DIR = dataDir;
  process.env.RPC_URL = RPC;
  process.env.CHAIN_ID = "31337";
  process.env.CHAIN_NAME = "Sovereign Devnet Smoke";
  process.env.CHAIN_MODE = "devnet";
  process.env.DEPLOYER_PRIVATE_KEY = ANVIL_KEY;
  process.env.GENESIS_VOUCHER_PRIVATE_KEY = ANVIL_KEY;
  process.env.SESSION_SECRET = "anvil-smoke-session-secret-0123456789";
  process.env.SOVEREIGN_DATA_DIR = dataDir;

  const anvilBin = process.env.ANVIL_BIN || "anvil";
  const anvil = spawn(anvilBin, ["--port", String(PORT), "--chain-id", "31337", "--silent"], { stdio: "ignore", windowsHide: true });
  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }) });
        if (r.ok) { ready = true; break; }
      } catch { /* wait */ }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!ready) throw new Error("Anvil did not start");

    const db = await import("../src/lib/db");
    const server = await import("../src/lib/chain/server");
    const { bootstrapChain } = await import("../src/lib/chain/bootstrap");
    const protocol = await import("../src/lib/genesis-protocol");
    const { verifyAndApplyTx } = await import("../src/lib/chain/tx-service");
    const { resolveGenesis, getGenesisRecord, getMintLifecycle, isRevealUnlocked, prepareMint, confirmGenesisMint } = protocol;

    db.resetDb();
    const deployer = privateKeyToAccount(ANVIL_KEY as `0x${string}`);
    const deployment = await server.deploySuite(deployer);
    server.setDeployment(deployment);
    db.setChainDeployment(deployment);

    const bootstrap = await bootstrapChain(deployment);
    const wallet = createWalletClient({ account: deployer, chain: server.getChainDefinition(), transport: http(RPC) });
    const publicClient = createPublicClient({ chain: server.getChainDefinition(), transport: http(RPC) });

    // Fresh agent created by the deployer wallet.
    const agent = db.createAgentDraft({
      name: "Anvil Voucher Agent",
      tagline: "Live V2 voucher smoke",
      description: "A complete agent draft used by the real Anvil smoke test to exercise the V2 ERC-721 voucher mint.",
      category: "assistant",
      creatorId: "cr-local",
      capabilities: ["coding"],
      owner: deployer.address,
    });
    const prepared = await prepareMint({ agentId: agent.id, actor: deployer.address, isAdmin: true, source: "creator" });
    const { voucher } = prepared;
    const viemVoucher = {
      recipient: voucher.recipient as `0x${string}`,
      agentIdHash: voucher.agentIdHash as `0x${string}`,
      collectionIdHash: voucher.collectionIdHash as `0x${string}`,
      tier: voucher.tier,
      edition: voucher.edition,
      supplyCap: voucher.supplyCap,
      collectionSupplyCap: voucher.collectionSupplyCap,
      deadline: BigInt(voucher.deadline),
      nonce: BigInt(voucher.nonce),
    };
    const metadataURI = `https://agents.aiazimara.com/api/agents/${agent.id}/metadata`;
    const mintAbi = server.abiOf("AgentIdentityNFTV2") as never;
    const hash = await wallet.writeContract({
      address: deployment.contracts.identity as `0x${string}`,
      abi: mintAbi,
      functionName: "mintWithVoucher",
      args: [viemVoucher, prepared.voucherSignature as `0x${string}`, metadataURI, deployer.address, BigInt(agent.royaltyBps)],
    });
    const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 60_000 });
    if (receipt.status !== "success") throw new Error("V2 mint reverted");

    // Same verification path as POST /api/tx kind=mint.
    const verified = await verifyAndApplyTx(
      { kind: "mint", hash, title: "Anvil V2 mint", payload: { agentId: agent.id } },
      deployer.address
    );
    if (!verified.ok) throw new Error(`tx verification failed: ${verified.title} ${verified.detail ?? ""}`);
    const minted = db.getAgentById(agent.id)!;
    const record = getGenesisRecord(agent.id)!;
    const lifecycle = getMintLifecycle(agent.id)!;
    const onchainOwner = (await publicClient.readContract({ address: deployment.contracts.identity as `0x${string}`, abi: mintAbi, functionName: "ownerOf", args: [BigInt(minted.tokenId!)] })) as string;
    const tierOnChain = await publicClient.readContract({ address: deployment.contracts.identity as `0x${string}`, abi: mintAbi, functionName: "tierOf", args: [BigInt(minted.tokenId!)] });

    const out = {
      live: true,
      anvilChainId: 31337,
      identityContract: deployment.contracts.identity,
      bootstrap: { ok: bootstrap.ok, minted: bootstrap.minted, orders: bootstrap.orders },
      mint: {
        agentId: agent.id,
        txHash: hash,
        tokenId: minted.tokenId,
        ownerOnChain: onchainOwner,
        ownerMatches: onchainOwner.toLowerCase() === deployer.address.toLowerCase(),
        tierOnChain: Number(tierOnChain),
        tierExpected: protocol.resolveGenesis(minted).tier.id,
        recordTier: record.tier,
        recordStatus: record.status,
        lifecycleState: lifecycle.state,
        lifecycleConsumed: lifecycle.consumed,
        revealUnlocked: isRevealUnlocked(minted),
        metadataCid: record.metadataCid,
        verifiedByServer: verified.ok,
      },
    };
    console.log(JSON.stringify(out, null, 2));
    const ok = onchainOwner.toLowerCase() === deployer.address.toLowerCase() && record.status === "verified" && lifecycle.consumed && isRevealUnlocked(minted);
    fs.rmSync(dataDir, { recursive: true, force: true });
    if (!ok) process.exit(1);
  } finally {
    try { anvil.kill(); } catch { /* ignore */ }
  }
}

main().catch((e) => {
  console.error("ANVIL SMOKE FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
