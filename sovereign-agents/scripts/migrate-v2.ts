/**
 * Migrate an existing V1 chain deployment to the V2 identity suite.
 *
 * Usage (from sovereign-agents/):
 *   RPC_URL=... CHAIN_ID=... DEPLOYER_PRIVATE_KEY=... DATABASE_URL=... \
 *   GENESIS_VOUCHER_PRIVATE_KEY=... npx bun scripts/migrate-v2.ts
 *
 * What it does:
 *  - loads persisted state (Postgres or file),
 *  - detects the active identity contract generation on-chain,
 *  - if V1: deploys the full V2 suite, switches the active deployment config,
 *    preserves the V1 addresses in `legacyDeployments`, cancels stale V1
 *    listings and opens a pending V2 claim for each existing agent,
 *  - if already V2: no-op.
 *
 * Owners then call POST /api/agents/[id]/migration-claim to receive a signed
 * voucher and submit it themselves (V2 enforces recipient == msg.sender).
 */
async function main() {
  const { initDb, db, persistNow } = await import("../src/lib/db");
  const { ensureChainReady, setDeployment, getDeployerAccount, getDeployment, detectIdentityVersion } = await import("../src/lib/chain/server");
  const { migrateToV2Suite, pendingMigrationSummary } = await import("../src/lib/chain/migrate-v2");

  const init = await initDb();
  if (db.chain) setDeployment(db.chain);
  const status = await ensureChainReady();
  if (!status.deployed) {
    console.log(JSON.stringify({ ok: false, stage: "ensureChainReady", status }, null, 2));
    process.exit(1);
  }
  const current = getDeployment();
  if (!current) {
    console.log(JSON.stringify({ ok: false, error: "No active deployment after ensureChainReady" }, null, 2));
    process.exit(1);
  }
  const version = current.identityVersion ?? (await detectIdentityVersion(current.contracts.identity));
  let result;
  if (version === 2) {
    result = { migrated: false, alreadyV2: true, fromIdentity: null, toIdentity: current.contracts.identity, legacyAgents: 0, claims: [], cancelledListings: 0, deployment: current };
  } else {
    const actor = getDeployerAccount()?.address ?? process.env.SOVEREIGN_ADMIN_ADDRESS ?? "cli-migration";
    result = await migrateToV2Suite({ actor });
    await persistNow();
  }
  console.log(
    JSON.stringify(
      {
        ok: true,
        dbSource: init.source,
        migrated: result.migrated,
        alreadyV2: result.alreadyV2,
        fromIdentity: result.fromIdentity,
        toIdentity: result.toIdentity,
        legacyAgents: result.legacyAgents,
        newClaims: result.claims.length,
        cancelledListings: result.cancelledListings,
        chainId: result.deployment.chainId,
        voucherSigner: result.deployment.voucherSigner ?? null,
        legacyDeployments: result.deployment.legacyDeployments?.length ?? 0,
        migration: result.deployment.migration ?? null,
        pendingClaims: pendingMigrationSummary(result.deployment.chainId),
        nextStep: "Owners of legacy tokens call POST /api/agents/[id]/migration-claim and submit the voucher to AgentIdentityNFTV2.",
      },
      null,
      2
    )
  );
}

main().catch((e) => {
  console.error("MIGRATION FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
