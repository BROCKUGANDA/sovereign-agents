/**
 * Real Anvil smoke test for the V1 → V2 chain migration + replacement claim.
 *
 * Deploys a real legacy AgentIdentityNFT (V1) on Anvil, mints a V1 token,
 * runs migrateToV2Suite(), then claims the V2 replacement token via the same
 * voucher + server verification path used by /api/tx.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createPublicClient, createWalletClient, http, type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const PORT = 8547;
const RPC = `http://127.0.0.1:${PORT}`;
const ANVIL_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as const;

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "sovereign-migration-smoke-"));
  process.env.SOVEREIGN_DATA_DIR = dataDir;
  process.env.RPC_URL = RPC;
  process.env.CHAIN_ID = "31337";
  process.env.CHAIN_NAME = "Sovereign Migration Smoke";
  process.env.CHAIN_MODE = "devnet";
  process.env.DEPLOYER_PRIVATE_KEY = ANVIL_KEY;
  process.env.GENESIS_VOUCHER_PRIVATE_KEY = ANVIL_KEY;
  process.env.SESSION_SECRET = "migration-smoke-session-secret-0123456789";

  const anvil = spawn(process.env.ANVIL_BIN || "anvil", ["--port", String(PORT), "--chain-id", "31337", "--silent"], { stdio: "ignore", windowsHide: true });
  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }) });
        if (r.ok) { ready = true; break; }
      } catch { /* wait for anvil */ }
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!ready) throw new Error("Anvil did not start");

    const db = await import("../src/lib/db");
    const server = await import("../src/lib/chain/server");
    const migration = await import("../src/lib/chain/migrate-v2");
    const genesis = await import("../src/lib/genesis-protocol");
    const { verifyAndApplyTx } = await import("../src/lib/chain/tx-service");
    const artifacts = (await import("../src/lib/chain/artifacts.json")).default as Record<string, { abi: readonly unknown[]; bytecode: string }>;

    db.resetDb();
    const deployer = privateKeyToAccount(ANVIL_KEY);
    const chain = server.getChainDefinition();
    const wallet = createWalletClient({ account: deployer, chain, transport: http(RPC) });
    const publicClient = createPublicClient({ chain, transport: http(RPC) });

    // 1. Deploy the real legacy V1 identity contract and mint legacy token #0.
    const v1Hash = await wallet.deployContract({
      abi: artifacts.AgentIdentityNFT.abi as never,
      bytecode: artifacts.AgentIdentityNFT.bytecode as `0x${string}`,
      args: ["Sovereign Agents", "SOVAG", deployer.address, deployer.address, deployer.address, 500, 1000, 0],
    });
    const v1Receipt = await publicClient.waitForTransactionReceipt({ hash: v1Hash, timeout: 60_000 });
    if (v1Receipt.status !== "success" || !v1Receipt.contractAddress) throw new Error("V1 identity deployment failed");
    const v1Identity = v1Receipt.contractAddress;
    const legacyMintHash = await wallet.writeContract({
      address: v1Identity,
      abi: artifacts.AgentIdentityNFT.abi as never,
      functionName: "mint",
      args: [deployer.address, "https://agents.aiazimara.com/api/agents/ag-atlas/metadata", deployer.address, 500],
    });
    const legacyMintReceipt = await publicClient.waitForTransactionReceipt({ hash: legacyMintHash, timeout: 60_000 });
    if (legacyMintReceipt.status !== "success") throw new Error("Legacy V1 mint failed");
    const legacyOwner = (await publicClient.readContract({ address: v1Identity, abi: artifacts.AgentIdentityNFT.abi as never, functionName: "ownerOf", args: [0n] })) as string;
    const detectedBefore = await server.detectIdentityVersion(v1Identity);
    if (detectedBefore !== 1) throw new Error("Expected V1 detection");

    // Active config points at the V1 suite (other legacy addresses are placeholders in this smoke).
    const legacyDeployment = {
      chainId: 31337,
      name: "Sovereign Devnet",
      rpcUrl: RPC,
      explorerUrl: "",
      deployedAt: new Date().toISOString(),
      deployer: deployer.address,
      identityVersion: 1 as const,
      bootstrapped: true,
      contracts: { identity: v1Identity, assets: v1Identity, marketplace: v1Identity, auction: v1Identity, license: v1Identity, delegation: v1Identity, fees: v1Identity },
    };
    server.setDeployment(legacyDeployment);

    // One legacy agent with an active stale listing.
    for (const a of db.db.agents) a.status = "draft";
    const atlas = db.getAgentById("ag-atlas")!;
    atlas.status = "minted";
    atlas.owner = deployer.address;
    atlas.contract = v1Identity;
    atlas.tokenId = "0";
    atlas.chainId = 31337;
    atlas.mintedAt = new Date().toISOString();
    atlas.capabilities = ["coding", "game"];
    if (db.db.listings.length > 0) {
      db.db.listings[0].agentId = atlas.id;
      db.db.listings[0].seller = deployer.address;
      db.db.listings[0].status = "active";
    }

    // 2. Migrate: deploy V2 suite, preserve V1, open claims.
    const result = await migration.migrateToV2Suite({ actor: deployer.address });
    if (!result.migrated || result.alreadyV2) throw new Error("Migration did not run");
    const newIdentity = result.deployment.contracts.identity;
    const newCode = await publicClient.getCode({ address: newIdentity as Address });
    const detectedAfter = await server.detectIdentityVersion(newIdentity);
    const pending = migration.getMigrationClaim("ag-atlas");
    if (!pending || pending.status !== "pending") throw new Error("Expected pending migration claim");

    // 3. Owner prepares + submits the V2 replacement mint.
    const prepared = await migration.prepareMigrationClaim("ag-atlas", deployer.address);
    const v = prepared.voucher;
    const voucherArg = {
      recipient: v.recipient as `0x${string}`,
      agentIdHash: v.agentIdHash as `0x${string}`,
      collectionIdHash: v.collectionIdHash as `0x${string}`,
      tier: v.tier,
      edition: v.edition,
      supplyCap: v.supplyCap,
      collectionSupplyCap: v.collectionSupplyCap,
      deadline: BigInt(v.deadline),
      nonce: BigInt(v.nonce),
    };
    const v2Hash = await wallet.writeContract({
      address: newIdentity as `0x${string}`,
      abi: server.abiOf("AgentIdentityNFTV2") as never,
      functionName: "mintWithVoucher",
      args: [voucherArg, prepared.voucherSignature as `0x${string}`, prepared.metadataURI, deployer.address, BigInt(atlas.royaltyBps)],
    });
    const v2Receipt = await publicClient.waitForTransactionReceipt({ hash: v2Hash, timeout: 60_000 });
    if (v2Receipt.status !== "success") throw new Error("V2 migration mint reverted");

    // 4. Server verification path used by POST /api/tx (kind=migration-claim).
    const verified = await verifyAndApplyTx({ kind: "migration-claim", hash: v2Hash, title: "Migration claim", payload: { agentId: "ag-atlas" } }, deployer.address);
    if (!verified.ok) throw new Error(`Migration verification failed: ${verified.title} ${verified.detail ?? ""}`);
    const updated = db.getAgentById("ag-atlas")!;
    const claim = migration.getMigrationClaim("ag-atlas")!;
    const newOwnerOnChain = (await publicClient.readContract({ address: newIdentity as `0x${string}`, abi: server.abiOf("AgentIdentityNFTV2") as never, functionName: "ownerOf", args: [BigInt(updated.tokenId!)] })) as string;

    // 5. New genesis mints on V2 are unblocked after migration.
    const fresh = db.createAgentDraft({ name: "Post Migration Agent", tagline: "V2 ready", description: "A complete draft created after migration to ensure the V2 voucher path is active.", category: "assistant", creatorId: "cr-local", capabilities: ["coding"], owner: deployer.address });
    const newMintPrep = await genesis.prepareMint({ agentId: fresh.id, actor: deployer.address, isAdmin: true, source: "creator" });

    const out = {
      ok: true,
      anvilChainId: 31337,
      v1: { identity: v1Identity, detectedVersion: detectedBefore, legacyOwner },
      migration: {
        migrated: result.migrated,
        fromIdentity: result.fromIdentity,
        toIdentity: result.toIdentity,
        newIdentityHasCode: !!newCode && newCode !== "0x",
        detectedVersionAfter: detectedAfter,
        legacyDeployments: result.deployment.legacyDeployments?.length ?? 0,
        cancelledListings: result.cancelledListings,
        claimsOpened: result.claims.length,
      },
      claim: {
        id: claim.id,
        status: claim.status,
        legacyContract: claim.legacyContract,
        legacyTokenId: claim.legacyTokenId,
        newTokenId: updated.tokenId,
        newContract: updated.contract,
        ownerOnChain: newOwnerOnChain,
        ownerMatches: newOwnerOnChain.toLowerCase() === deployer.address.toLowerCase(),
        provenanceEvent: updated.provenance.some((p) => p.type === "migrated"),
        verifiedByServer: verified.ok,
      },
      postMigrationMint: { tier: newMintPrep.record.tier, verifyingContract: newMintPrep.voucher.verifyingContract, usesNewIdentity: newMintPrep.voucher.verifyingContract.toLowerCase() === newIdentity.toLowerCase() },
    };
    console.log(JSON.stringify(out, null, 2));
    const ok = result.migrated && detectedAfter === 2 && claim.status === "claimed" && claim.legacyTokenId === "0" && updated.contract?.toLowerCase() === newIdentity.toLowerCase() && out.claim.ownerMatches && out.postMigrationMint.usesNewIdentity;
    fs.rmSync(dataDir, { recursive: true, force: true });
    if (!ok) process.exit(1);
  } finally {
    try { anvil.kill(); } catch { /* ignore */ }
  }
}

main().catch((e) => {
  console.error("MIGRATION SMOKE FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
