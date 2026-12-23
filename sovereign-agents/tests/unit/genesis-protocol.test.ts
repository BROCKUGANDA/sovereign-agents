import { beforeEach, describe, expect, test } from "bun:test";
import { privateKeyToAccount } from "viem/accounts";
import * as db from "../../src/lib/db";
import {
  GENESIS_POLICY_VERSION,
  GenesisError,
  acknowledgeReveal,
  collaborationMessage,
  confirmGenesisMint,
  countTierSupply,
  createGenesisCollection,
  createGenesisTemplate,
  getGenesisRecord,
  getMintLifecycle,
  isRevealUnlocked,
  prepareMint,
  recoverMetadata,
  resolveGenesis,
  resolveTierForMint,
  provenanceGaps,
  completeProvenance,
  getGenesisCompletions,
  validateContributorShares,
} from "../../src/lib/genesis-protocol";
import { tierForRarity as legacyTierForRarity } from "../../src/lib/genesis";
import { getContent } from "../../src/lib/content";

const OWNER = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
const OTHER = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const THIRD = privateKeyToAccount("0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a");
const TX = `0x${"ab".repeat(32)}`;
const CONTRACT = "0x1111111111111111111111111111111111111111";

function draft(name = "Test Agent", owner = OTHER.address, capabilities = ["coding", "game"]) {
  return db.createAgentDraft({
    name,
    tagline: "A test agent",
    description: "A complete test agent description that is long enough to pass server validation for minting.",
    category: "assistant",
    creatorId: "cr-local",
    capabilities,
    owner,
  });
}

beforeEach(() => {
  db.resetDb();
  db.db.adminRoles = { [OWNER.address.toLowerCase()]: "owner" };
});

describe("Genesis tier policy", () => {
  test("legacy rarity fallback is deterministic and never hash-promotes mythic", () => {
    expect(legacyTierForRarity("mythic", "seed-1").id).toBe("sovereign");
    expect(legacyTierForRarity("mythic", "seed-2").id).toBe("sovereign");
    for (let i = 0; i < 200; i++) expect(legacyTierForRarity("mythic", `seed-${i}`).id).toBe("sovereign");
  });

  test("caller cannot choose a higher tier as a non-admin creator", () => {
    expect(() => resolveTierForMint({ source: "creator", collectionId: null, requestedTier: "elite", callerIsAdmin: false })).toThrow(GenesisError);
    try {
      resolveTierForMint({ source: "creator", collectionId: null, requestedTier: "transcendent", callerIsAdmin: false });
      throw new Error("expected refusal");
    } catch (e) {
      expect(e).toBeInstanceOf(GenesisError);
      expect((e as GenesisError).status).toBe(403);
    }
    const auto = resolveTierForMint({ source: "creator", collectionId: null, requestedTier: null, callerIsAdmin: false });
    expect(auto.tier).toBe("initiate");
  });

  test("source determines the default tier: template -> ascendant, collaborative -> elite", () => {
    expect(resolveTierForMint({ source: "template", collectionId: null, requestedTier: null, callerIsAdmin: false }).tier).toBe("ascendant");
    expect(resolveTierForMint({ source: "collaborative", collectionId: null, requestedTier: null, callerIsAdmin: false }).tier).toBe("elite");
    expect(resolveTierForMint({ source: "import", collectionId: null, requestedTier: null, callerIsAdmin: false }).tier).toBe("initiate");
  });

  test("non-admin cannot get TRANSCENDENT even in an official collection", () => {
    const col = createGenesisCollection({ actor: OWNER.address, name: "Curated", supplyCap: 10, status: "published" });
    let caught: GenesisError | null = null;
    try {
      resolveTierForMint({ source: "official_collection", collectionId: col.id, requestedTier: "transcendent", callerIsAdmin: false });
    } catch (e) {
      caught = e as GenesisError;
    }
    expect(caught).not.toBeNull();
    expect(caught!.status).toBe(403);
    // Admin may pin a tier inside a collection they control.
    const adminPinned = resolveTierForMint({ source: "official_collection", collectionId: col.id, requestedTier: "transcendent", callerIsAdmin: true });
    expect(adminPinned.tier).toBe("transcendent");
  });
});

describe("prepare-mint, lifecycle and recovery", () => {
  test("prepare-mint is idempotent, reserves an edition and signs a voucher without trusting client tier", async () => {
    const a = draft("Creator Mint");
    const res = await prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "creator" });
    expect(res.record.source).toBe("creator");
    expect(res.record.tier).toBe("initiate");
    expect(res.record.editionNumber).toBe(1);
    expect(res.reused).toBe(false);
    expect(res.voucher.tier).toBe(0);
    expect(res.voucher.recipient.toLowerCase()).toBe(OTHER.address.toLowerCase());
    expect(res.voucherSignature).toMatch(/^0x[0-9a-f]+$/i);
    expect(res.typedData.primaryType).toBe("MintVoucher");
    expect(res.lifecycle.state).toBe("AWAITING_SIGNATURE");
    expect(res.lifecycle.consumed).toBe(false);

    const again = await prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "creator" });
    expect(again.reused).toBe(true);
    expect(again.lifecycle.id).toBe(res.lifecycle.id);
    expect(again.record.editionNumber).toBe(1);
    expect(again.voucher.nonce).toBe(res.voucher.nonce);
    expect(countTierSupply(null, "initiate")).toBe(1);
  });

  test("forged tier in the API request is rejected with 403 for a non-admin", async () => {
    const a = draft("Forged Tier");
    let caught: GenesisError | null = null;
    try {
      await prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "creator", requestedTier: "elite" });
    } catch (e) {
      caught = e as GenesisError;
    }
    expect(caught).not.toBeNull();
    expect(caught!.status).toBe(403);
    expect(db.db.mintLifecycles.length).toBe(0);
  });

  test("supply caps are enforced across prepares in a collection", async () => {
    const col = createGenesisCollection({
      actor: OWNER.address,
      name: "One Elite",
      supplyCap: 5,
      status: "published",
      tiers: [{ tier: "elite", maxSupply: 1, eligibleSources: ["official_collection"] }],
    });
    const a = draft("First Elite", OTHER.address);
    const first = await prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "official_collection", collectionId: col.id });
    expect(first.record.tier).toBe("elite");
    expect(first.record.editionNumber).toBe(1);

    const b = draft("Second Elite", THIRD.address);
    let caught: GenesisError | null = null;
    try {
      await prepareMint({ agentId: b.id, actor: THIRD.address, isAdmin: false, source: "official_collection", collectionId: col.id });
    } catch (e) {
      caught = e as GenesisError;
    }
    expect(caught).not.toBeNull();
    expect(caught!.status).toBe(409);
    expect(getMintLifecycle(b.id)).toBeUndefined();
  });

  test("Template Genesis can reference a minted parent agent directly (Forge picker path)", async () => {
    const parent = db.getAgentById("ag-atlas")!;
    parent.status = "minted";
    parent.tokenId = parent.tokenId ?? "5";
    const child = draft("Picker Derivative", OTHER.address, ["coding"]);
    const res = await prepareMint({ agentId: child.id, actor: OTHER.address, isAdmin: false, source: "template", parentAgentId: "ag-atlas" });
    expect(res.record.source).toBe("template");
    expect(res.record.parentAgentId).toBe("ag-atlas");
    expect(res.record.templateId).toBeNull();
    expect(res.record.tier).toBe("ascendant");
    expect(provenanceGaps(child).some((g) => g.field === "parentTemplateId")).toBe(false);

    // Missing or draft parent is rejected before any lifecycle is created.
    const orphan = draft("Orphan Derivative", OTHER.address, ["coding"]);
    let err: GenesisError | null = null;
    try {
      await prepareMint({ agentId: orphan.id, actor: OTHER.address, isAdmin: false, source: "template", parentAgentId: "ag-missing" });
    } catch (e) {
      err = e as GenesisError;
    }
    expect(err?.status).toBe(404);
    expect(getMintLifecycle(orphan.id)).toBeUndefined();
  });

  test("every genesis source produces its origin record and attribution", async () => {
    // Template
    const tpl = createGenesisTemplate({ actor: OWNER.address, name: "Coder Blueprint", capabilities: ["coding"], sourceAgentId: "ag-atlas" }, ["coding", "game"]);
    const tplDraft = draft("Template Derivative", OTHER.address, ["coding"]);
    const tplRes = await prepareMint({ agentId: tplDraft.id, actor: OTHER.address, isAdmin: false, source: "template", templateId: tpl.id });
    expect(tplRes.record.source).toBe("template");
    expect(tplRes.record.templateId).toBe(tpl.id);
    expect(tplRes.record.parentAgentId).toBe("ag-atlas");
    expect(tplRes.record.tier).toBe("ascendant");

    // Import
    const imp = draft("Imported Agent", OTHER.address, ["coding"]);
    await expect(prepareMint({ agentId: imp.id, actor: OTHER.address, isAdmin: false, source: "import" })).rejects.toThrow();
    const impRes = await prepareMint({ agentId: imp.id, actor: OTHER.address, isAdmin: false, source: "import", importFramework: "langchain", importSourceUrl: "https://example.com/agent", importRightsConfirmed: true });
    expect(impRes.record.source).toBe("import");
    expect(impRes.record.tier).toBe("initiate");
    expect(db.db.genesisEvents.some((e) => e.agentId === imp.id && e.type === "source.imported")).toBe(true);

    // Collaborative
    const collab = draft("Collaborative Agent", OTHER.address, ["coding"]);
    const contributors = [
      { address: OTHER.address, bps: 7000, role: "lead" },
      { address: THIRD.address, bps: 3000, role: "artist" },
    ];
    const message = collaborationMessage(collab.id, contributors);
    const signed = [
      { ...contributors[0], signature: await OTHER.signMessage({ message }) },
      { ...contributors[1], signature: await THIRD.signMessage({ message }) },
    ];
    const both = draft("Collab No Sign", OTHER.address, ["coding"]);
    await expect(prepareMint({ agentId: both.id, actor: OTHER.address, isAdmin: false, source: "collaborative", contributors: contributors.map((c) => ({ ...c, signature: "0xdead" })) })).rejects.toThrow();
    const cRes = await prepareMint({ agentId: collab.id, actor: OTHER.address, isAdmin: false, source: "collaborative", contributors: signed });
    expect(cRes.record.source).toBe("collaborative");
    expect(cRes.record.tier).toBe("elite");
    expect(cRes.record.contributors.length).toBe(2);
    expect(cRes.record.contributors.reduce((s, c) => s + c.bps, 0)).toBe(10000);
    expect(db.db.genesisEvents.some((e) => e.agentId === collab.id && e.type === "source.collaborative")).toBe(true);

    // Official collection (admin pins tier for curator drop)
    const col = createGenesisCollection({ actor: OWNER.address, name: "Official Season", status: "published", supplyCap: 100 });
    const official = draft("Official Agent", OWNER.address, ["coding"]);
    const oRes = await prepareMint({ agentId: official.id, actor: OWNER.address, isAdmin: true, source: "official_collection", collectionId: col.id, requestedTier: "sovereign" });
    expect(oRes.record.source).toBe("official_collection");
    expect(oRes.record.tier).toBe("sovereign");
    expect(oRes.record.collectionId).toBe(col.id);
  });

  test("collaborative splits must total exactly 10000 bps", async () => {
    const a = draft("Bad Splits", OTHER.address, ["coding"]);
    let caught: GenesisError | null = null;
    try {
      await prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "collaborative", contributors: [{ address: OTHER.address, bps: 9000, role: "x" }, { address: THIRD.address, bps: 500, role: "y" }] });
    } catch (e) {
      caught = e as GenesisError;
    }
    expect(caught).not.toBeNull();
    expect(caught!.status).toBe(400);
  });

  test("incomplete drafts cannot be prepared for mint", async () => {
    const a = db.createAgentDraft({ name: "Incomplete", creatorId: "cr-local", owner: OTHER.address });
    let caught: GenesisError | null = null;
    try {
      await prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "creator" });
    } catch (e) {
      caught = e as GenesisError;
    }
    expect(caught).not.toBeNull();
    expect(caught!.status).toBe(400);
    expect(caught!.message).toContain("Description");
  });

  test("mint confirmation requires verified on-chain state, unlocks reveal only after metadata check, and never mints twice", async () => {
    const a = draft("Lifecycle Agent");
    expect(isRevealUnlocked(a)).toBe(false);
    const prepared = await prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "creator" });
    expect(isRevealUnlocked(a)).toBe(false);
    expect(acknowledgeReveal(a.id, OTHER.address).ok).toBe(false);

    const confirmed = await confirmGenesisMint({
      agentId: a.id,
      actor: OTHER.address,
      txHash: TX,
      chainId: 31337,
      tokenId: "42",
      contractAddress: CONTRACT,
      metadataURI: `https://agents.aiazimara.com/api/agents/${a.id}/metadata`,
      blockNumber: 123,
    });
    expect(confirmed.metadataVerified).toBe(true);
    expect(confirmed.record.status).toBe("verified");
    expect(confirmed.record.confirmationState).toBe("confirmed");
    expect(confirmed.record.tokenId).toBe("42");
    expect(confirmed.record.metadataCid).toBeTruthy();
    expect(confirmed.lifecycle.state).toBe("GENESIS_PENDING");
    expect(confirmed.lifecycle.consumed).toBe(true);
    expect(confirmed.agent.status).toBe("minted");
    expect(confirmed.agent.tokenId).toBe("42");
    expect(confirmed.agent.genesisTier).toBe("initiate");
    expect(confirmed.agent.genesisSource).toBe("creator");
    expect(confirmed.record.id).toBe(prepared.record.id);
    expect(isRevealUnlocked(confirmed.agent)).toBe(true);

    const meta = await getContent(confirmed.record.metadataCid!);
    expect(meta).toBeTruthy();
    expect(JSON.parse(meta!.bytes.toString()).properties.genesis_tier).toBe("INITIATE");
    expect(JSON.parse(meta!.bytes.toString()).properties.genesis_source).toBe("creator");

    // Second prepare or confirm is refused — never mint twice.
    await expect(prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "creator" })).rejects.toThrow();
    await expect(confirmGenesisMint({ agentId: a.id, actor: OTHER.address, txHash: TX, chainId: 31337, tokenId: "42", contractAddress: CONTRACT, metadataURI: `https://agents.aiazimara.com/api/agents/${a.id}/metadata` })).rejects.toThrow();

    const ack = acknowledgeReveal(a.id, OTHER.address);
    expect(ack.ok).toBe(true);
    expect(getMintLifecycle(a.id)!.state).toBe("COMPLETE");
    expect(getGenesisRecord(a.id)!.revealAcknowledgedAt).toBeTruthy();
    const firstAckAt = getGenesisRecord(a.id)!.revealAcknowledgedAt;
    acknowledgeReveal(a.id, OTHER.address);
    expect(getGenesisRecord(a.id)!.revealAcknowledgedAt).toBe(firstAckAt);
  });

  test("a confirmed mint with invalid metadata stays locked in RECOVERING and can be recovered without reminting", async () => {
    const a = draft("Recovery Agent");
    await prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "creator" });
    const failedMeta = await confirmGenesisMint({
      agentId: a.id,
      actor: OTHER.address,
      txHash: TX,
      chainId: 31337,
      tokenId: "77",
      contractAddress: CONTRACT,
      metadataURI: "http://127.0.0.1:1/unreachable-metadata",
    });
    expect(failedMeta.metadataVerified).toBe(false);
    expect(failedMeta.lifecycle.state).toBe("RECOVERING");
    expect(failedMeta.lifecycle.consumed).toBe(false);
    expect(failedMeta.record.status).toBe("minted");
    expect(isRevealUnlocked(failedMeta.agent)).toBe(false);
    expect(getGenesisRecord(a.id)!.status).toBe("minted");

    // Cannot re-prepare or re-confirm while recovering.
    await expect(prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "creator" })).rejects.toThrow();

    // Point the record at the real metadata and recover.
    const record = getGenesisRecord(a.id)!;
    record.metadataURI = `https://agents.aiazimara.com/api/agents/${a.id}/metadata`;
    const recovered = await recoverMetadata(a.id, OTHER.address);
    expect(recovered.state).toBe("GENESIS_PENDING");
    expect(recovered.consumed).toBe(true);
    expect(getGenesisRecord(a.id)!.status).toBe("verified");
    expect(isRevealUnlocked(db.getAgentById(a.id)!)).toBe(true);
    expect(db.db.genesisEvents.some((e) => e.agentId === a.id && e.type === "mint.recovered")).toBe(true);
  });

  test("legacy agents resolve with a documented legacy fallback and are never silently relabelled", () => {
    const legacy = db.getAgentById("ag-atlas")!;
    const g = resolveGenesis(legacy);
    expect(g.legacy).toBe(true);
    expect(g.originLabel).toMatch(/Legacy/i);
    expect(getGenesisRecord(legacy.id)).toBeUndefined();
  });

  test("a template provenance gap is cleared only by an owner attestation; the sealed record is never rewritten", async () => {
    const a = draft("Gap Template Agent", OTHER.address, ["coding"]);
    const prep = await prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "template", parentAgentId: "ag-atlas" });
    const record = getGenesisRecord(a.id)!;
    expect(record.parentAgentId).toBe("ag-atlas");
    // Simulate a legacy/broken record whose sealed parent fields are empty.
    record.parentAgentId = null;
    record.templateId = null;
    a.status = "minted";
    a.tokenId = "9001";
    const sealedCopy = JSON.parse(JSON.stringify(record));

    const gaps = provenanceGaps(a);
    expect(gaps.map((g) => g.field)).toEqual(["parentTemplateId"]);

    // Non-owner cannot attest.
    let err: GenesisError | null = null;
    try {
      completeProvenance({ agentId: a.id, actor: THIRD.address, field: "parentTemplateId", value: "ag-atlas" });
    } catch (e) {
      err = e as GenesisError;
    }
    expect(err?.status).toBe(403);

    // Field-to-origin pairing is enforced.
    err = null;
    try {
      completeProvenance({ agentId: a.id, actor: OTHER.address, field: "contributors", value: [{ address: OTHER.address, bps: 10000, role: "creator" }] });
    } catch (e) {
      err = e as GenesisError;
    }
    expect(err?.status).toBe(409);

    const res = completeProvenance({ agentId: a.id, actor: OTHER.address, field: "parentTemplateId", value: "ag-atlas" });
    expect(res.completion.field).toBe("parentTemplateId");
    expect(res.completion.attestedBy).toBe(OTHER.address.toLowerCase());
    expect(res.gaps).toEqual([]);
    expect(getGenesisCompletions(a.id).length).toBe(1);

    // Sealed genesis record is untouched.
    const after = getGenesisRecord(a.id)!;
    expect(after.parentAgentId).toBeNull();
    expect(after.templateId).toBeNull();
    expect({ ...after, revealAcknowledgedAt: undefined }).toMatchObject({ ...sealedCopy });
    expect(db.db.genesisEvents.some((e) => e.agentId === a.id && e.type === "provenance.attested")).toBe(true);

    // Already-attested fields return 409.
    err = null;
    try {
      completeProvenance({ agentId: a.id, actor: OTHER.address, field: "parentTemplateId", value: "ag-atlas" });
    } catch (e) {
      err = e as GenesisError;
    }
    expect(err?.status).toBe(409);
  });

  test("collaborative contributor attestation validates shares (>100% rejected) and clears the gap", async () => {
    const a = draft("Gap Collab Agent", OTHER.address, ["coding"]);
    await prepareMint({ agentId: a.id, actor: OTHER.address, isAdmin: false, source: "creator" });
    const record = getGenesisRecord(a.id)!;
    record.source = "collaborative";
    record.contributors = [];
    a.status = "minted";
    a.tokenId = "9002";
    expect(provenanceGaps(a).map((g) => g.field)).toContain("contributors");

    expect(validateContributorShares([{ address: OTHER.address, bps: 6000, role: "a" }, { address: THIRD.address, bps: 5000, role: "b" }])).toContain("exceed 100%");
    let err: GenesisError | null = null;
    try {
      completeProvenance({ agentId: a.id, actor: OTHER.address, field: "contributors", value: [{ address: OTHER.address, bps: 6000, role: "a" }, { address: THIRD.address, bps: 5000, role: "b" }] });
    } catch (e) {
      err = e as GenesisError;
    }
    expect(err?.status).toBe(400);
    expect(getGenesisCompletions(a.id).length).toBe(0);

    const ok = completeProvenance({ agentId: a.id, actor: OTHER.address, field: "contributors", value: [{ address: OTHER.address, bps: 6000, role: "lead" }, { address: THIRD.address, bps: 3000, role: "artist" }] });
    expect(ok.gaps).toEqual([]);
    expect(Array.isArray(ok.completion.value)).toBe(true);
    // The sealed record still has no contributors — the completion lives separately.
    expect(getGenesisRecord(a.id)!.contributors).toEqual([]);
    expect(validateContributorShares(ok.completion.value as { address: string; bps: number }[])).toBeNull();
  });
});
