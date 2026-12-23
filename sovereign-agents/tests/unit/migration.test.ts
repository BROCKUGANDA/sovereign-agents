import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { privateKeyToAccount } from "viem/accounts";
import * as db from "../../src/lib/db";
import { setDeployment } from "../../src/lib/chain/server";
import { prepareMigrationClaim, confirmMigrationClaim, getMigrationClaim, MigrationError } from "../../src/lib/chain/migrate-v2";
import { prepareMint, GenesisError, resolveGenesis, TIER_INDEX } from "../../src/lib/genesis-protocol";

const OWNER = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
const OTHER = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const OLD_IDENTITY = `0x${"aa".repeat(20)}`;
const NEW_IDENTITY = `0x${"bb".repeat(20)}`;

function deployment(identity: string, identityVersion: 1 | 2) {
  return {
    chainId: 31337,
    name: "Sovereign Devnet",
    rpcUrl: "http://127.0.0.1:8545",
    explorerUrl: "",
    deployedAt: new Date().toISOString(),
    deployer: OWNER.address,
    identityVersion,
    voucherSigner: OWNER.address,
    legacyDeployments: [],
    contracts: { identity, assets: OLD_IDENTITY, marketplace: OLD_IDENTITY, auction: OLD_IDENTITY, license: OLD_IDENTITY, delegation: OLD_IDENTITY, fees: OLD_IDENTITY },
  } as const;
}

beforeEach(() => {
  db.resetDb();
  db.db.adminRoles = { [OWNER.address.toLowerCase()]: "owner" };
  setDeployment(null);
});

afterEach(() => {
  setDeployment(null);
});

describe("V1 → V2 chain migration", () => {
  test("new genesis mints are blocked while the active identity is legacy V1", async () => {
    setDeployment(deployment(OLD_IDENTITY, 1) as never);
    const agent = db.createAgentDraft({
      name: "Blocked Mint",
      tagline: "V1 chain",
      description: "A complete draft description that is longer than forty characters for validation purposes.",
      category: "assistant",
      creatorId: "cr-local",
      capabilities: ["coding"],
      owner: OTHER.address,
    });
    let err: GenesisError | null = null;
    try {
      await prepareMint({ agentId: agent.id, actor: OTHER.address, isAdmin: false, source: "creator" });
    } catch (e) {
      err = e as GenesisError;
    }
    expect(err).not.toBeNull();
    expect(err!.status).toBe(409);
    expect(err!.message).toMatch(/migration|V1/i);
    expect(getMigrationClaim(agent.id)).toBeUndefined();
  });

  test("owner prepares a V2 replacement voucher for a legacy token and confirms it exactly once", async () => {
    const agent = db.getAgentById("ag-atlas")!;
    agent.status = "minted";
    agent.owner = OTHER.address;
    agent.contract = OLD_IDENTITY;
    agent.tokenId = "1";
    agent.chainId = 31337;
    setDeployment(deployment(NEW_IDENTITY, 2) as never);

    // Only the current owner can prepare.
    let err: MigrationError | null = null;
    try {
      await prepareMigrationClaim("ag-atlas", OWNER.address);
    } catch (e) {
      err = e as MigrationError;
    }
    expect(err?.status).toBe(403);

    const first = await prepareMigrationClaim("ag-atlas", OTHER.address);
    expect(first.reused).toBe(false);
    expect(first.claim.status).toBe("pending");
    expect(first.voucher.recipient.toLowerCase()).toBe(OTHER.address.toLowerCase());
    expect(first.voucher.verifyingContract.toLowerCase()).toBe(NEW_IDENTITY.toLowerCase());
    expect(first.voucher.tier).toBe(TIER_INDEX[resolveGenesis(agent).tier.id]);
    expect(first.voucher.agentIdHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(first.voucherSignature).toMatch(/^0x[0-9a-f]+$/);
    expect(first.metadataURI).toContain(`/api/agents/ag-atlas/metadata`);

    const again = await prepareMigrationClaim("ag-atlas", OTHER.address);
    expect(again.reused).toBe(true);
    expect(again.voucher.nonce).toBe(first.voucher.nonce);
    expect(again.voucher.edition).toBe(first.voucher.edition);
    expect(db.db.migrationClaims.filter((c) => c.agentId === "ag-atlas").length).toBe(1);

    // Recipient mismatch is rejected.
    let confirmErr: MigrationError | null = null;
    try {
      confirmMigrationClaim({ agentId: "ag-atlas", actor: OWNER.address, txHash: `0x${"11".repeat(32)}`, chainId: 31337, tokenId: "77", contractAddress: NEW_IDENTITY, metadataURI: first.metadataURI });
    } catch (e) {
      confirmErr = e as MigrationError;
    }
    expect(confirmErr?.status).toBe(403);

    const confirmed = confirmMigrationClaim({ agentId: "ag-atlas", actor: OTHER.address, txHash: `0x${"12".repeat(32)}`, chainId: 31337, tokenId: "77", contractAddress: NEW_IDENTITY, metadataURI: first.metadataURI });
    expect(confirmed.tokenId).toBe("77");
    const updated = db.getAgentById("ag-atlas")!;
    expect(updated.contract?.toLowerCase()).toBe(NEW_IDENTITY.toLowerCase());
    expect(updated.tokenId).toBe("77");
    expect(updated.owner).toBe(OTHER.address);
    expect(updated.provenance.some((p) => p.type === "migrated" && p.txHash === `0x${"12".repeat(32)}`)).toBe(true);
    const claim = getMigrationClaim("ag-atlas")!;
    expect(claim.status).toBe("claimed");
    // Legacy record is preserved in the claim and never overwritten.
    expect(claim.legacyContract.toLowerCase()).toBe(OLD_IDENTITY.toLowerCase());
    expect(claim.legacyTokenId).toBe("1");
    expect(claim.newTokenId).toBe("77");
    expect(claim.claimedAt).toBeTruthy();

    // A consumed claim can never be prepared or confirmed again.
    let againErr: MigrationError | null = null;
    try {
      await prepareMigrationClaim("ag-atlas", OTHER.address);
    } catch (e) {
      againErr = e as MigrationError;
    }
    expect(againErr?.status).toBe(409);
    expect(() => confirmMigrationClaim({ agentId: "ag-atlas", actor: OTHER.address, txHash: `0x${"13".repeat(32)}`, chainId: 31337, tokenId: "78", contractAddress: NEW_IDENTITY, metadataURI: first.metadataURI })).toThrow();
  });

  test("an agent already on the V2 identity is not claimable; second legacy claim gets a unique edition", async () => {
    const current = db.getAgentById("ag-vega")!;
    current.status = "minted";
    current.owner = OTHER.address;
    current.contract = NEW_IDENTITY;
    current.tokenId = "9";
    current.chainId = 31337;
    setDeployment(deployment(NEW_IDENTITY, 2) as never);
    let err: MigrationError | null = null;
    try {
      await prepareMigrationClaim("ag-vega", OTHER.address);
    } catch (e) {
      err = e as MigrationError;
    }
    expect(err?.status).toBe(409);

    // Two legacy tokens owned by the same owner get distinct editions.
    for (const [id, token] of [["ag-atlas", "1"], ["ag-nyx", "2"]] as const) {
      const a = db.getAgentById(id)!;
      a.status = "minted";
      a.owner = OTHER.address;
      a.contract = OLD_IDENTITY;
      a.tokenId = token;
      a.chainId = 31337;
    }
    const c1 = await prepareMigrationClaim("ag-atlas", OTHER.address);
    const c2 = await prepareMigrationClaim("ag-nyx", OTHER.address);
    expect(c2.voucher.collectionIdHash).toBe(c1.voucher.collectionIdHash);
    expect(c2.voucher.edition).not.toBe(c1.voucher.edition);
    expect(c2.voucher.nonce).not.toBe(c1.voucher.nonce);
  });
});
