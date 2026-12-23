import { beforeEach, describe, expect, test } from "bun:test";
import {
  acceptOffer,
  cancelListing,
  connectWallet,
  createListing,
  createTx,
  db,
  declineOffer,
  getAdminAddress,
  getAgentById,
  getListing,
  isAdminAddress,
  issueLicense,
  makeOffer,
  mintAgent,
  placeOffer,
  purchaseListing,
  resetDb,
  resolveOffer,
  resolveTxStatus,
  transferAgent,
  updateAgent,
} from "../../src/lib/db";
import { DEMO_ADDRESS } from "../../src/lib/seed";

const ATTACKER = "0x1111111111111111111111111111111111111111";

beforeEach(() => {
  resetDb();
});

describe("agent mutations", () => {
  test("updateAgent only writes whitelisted editable fields", () => {
    const agent = getAgentById("ag-atlas")!;
    const originalOwner = agent.owner;
    const originalToken = agent.tokenId;
    const originalRoyalty = agent.royaltyBps;
    updateAgent("ag-atlas", {
      name: "ATLAS-7",
      owner: ATTACKER,
      tokenId: "999999",
      royaltyBps: 999999,
      status: "deployed",
      id: "hijacked",
    } as never);
    expect(agent.name).toBe("ATLAS-7");
    expect(agent.owner).toBe(originalOwner);
    expect(agent.tokenId).toBe(originalToken);
    expect(agent.royaltyBps).toBe(originalRoyalty);
    expect(agent.id).toBe("ag-atlas");
  });

  test("mintAgent refuses to re-mint an already minted agent", () => {
    expect(mintAgent("ag-nyx", { txHash: "0xabc", chainId: 1 })).toBeUndefined();
  });

  test("tokenId alias cannot hijack lookups after updateAgent strips tokenId", () => {
    updateAgent("ag-vega", { tokenId: "ag-atlas" } as never);
    expect(getAgentById("ag-atlas")?.id).toBe("ag-atlas");
    expect(getAgentById("ag-vega")?.tokenId).toBe("29");
  });
});

describe("listings", () => {
  test("rejects duplicate active listing for the same agent", () => {
    expect(createListing({ agentId: "ag-atlas", seller: DEMO_ADDRESS, type: "fixed", priceEth: 1 })).toBeUndefined();
  });
  test("rejects invalid prices (<=0, NaN, > MAX)", () => {
    expect(createListing({ agentId: "ag-vega", seller: DEMO_ADDRESS, type: "fixed", priceEth: 0 })).toBeUndefined();
    expect(createListing({ agentId: "ag-vega", seller: DEMO_ADDRESS, type: "fixed", priceEth: NaN })).toBeUndefined();
    expect(createListing({ agentId: "ag-vega", seller: DEMO_ADDRESS, type: "fixed", priceEth: Infinity })).toBeUndefined();
    expect(createListing({ agentId: "ag-vega", seller: DEMO_ADDRESS, type: "fixed", priceEth: 1e9 })).toBeUndefined();
  });
  test("rejects listing a draft", () => {
    expect(createListing({ agentId: "ag-65erzjyr0k", seller: DEMO_ADDRESS, type: "fixed", priceEth: 1 })).toBeUndefined();
  });
  test("purchaseListing refuses sold/cancelled listings", () => {
    expect(purchaseListing("ls-10", ATTACKER, "0xtx")).toBeUndefined();
    const l = createListing({ agentId: "ag-lumen", seller: DEMO_ADDRESS, type: "fixed", priceEth: 2 })!;
    cancelListing(l.id);
    expect(purchaseListing(l.id, ATTACKER, "0xtx")).toBeUndefined();
    expect(getAgentById("ag-lumen")?.owner).toBe(DEMO_ADDRESS);
  });
  test("purchaseListing settles ownership, price, activity and balance atomically", () => {
    const before = db.demoBalanceEth;
    const res = purchaseListing("ls-4", ATTACKER, "0xtx-sale");
    expect(res?.agent.owner).toBe(ATTACKER);
    expect(res?.agent.lastSaleEth).toBe(5.9);
    expect(res?.listing.status).toBe("sold");
    expect(db.demoBalanceEth).toBeCloseTo(before - 5.9, 6);
  });
  test("purchaseListing refuses an auction before endsAt", () => {
    const l = createListing({ agentId: "ag-lumen", seller: DEMO_ADDRESS, type: "auction", priceEth: 3 })!;
    // auction listings end 24h in the future
    expect(purchaseListing(l.id, ATTACKER, "0xtx")).toBeUndefined();
    expect(getAgentById("ag-lumen")?.owner).not.toBe(ATTACKER);
    expect(getListing(l.id)?.status).toBe("active");
  });
});

describe("offers", () => {
  test("placeOffer rejects sold listings, invalid amounts and self-offers", () => {
    expect(placeOffer("ls-10", ATTACKER, 1)).toBeUndefined();
    expect(placeOffer("ls-1", ATTACKER, -1)).toBeUndefined();
    expect(placeOffer("ls-1", ATTACKER, NaN)).toBeUndefined();
    expect(placeOffer("ls-1", DEMO_ADDRESS, 1)).toBeUndefined(); // seller is DEMO_ADDRESS
    expect(placeOffer("ls-1", ATTACKER, 0.0000001)).toBeUndefined();
  });
  test("acceptOffer rejects already-declined offers and settles active ones", () => {
    const offer = placeOffer("ls-1", ATTACKER, 8)!;
    declineOffer(offer.id);
    expect(acceptOffer(offer.id, "0xtx")).toBeUndefined();
    const offer2 = placeOffer("ls-1", ATTACKER, 8)!;
    const res = acceptOffer(offer2.id, "0xtx2");
    expect(res?.agent.owner).toBe(ATTACKER);
    expect(res?.listing.status).toBe("sold");
  });
  test("declineOffer recomputes topOfferEth from remaining active offers", () => {
    const l = createListing({ agentId: "ag-lumen", seller: DEMO_ADDRESS, type: "fixed", priceEth: 3 })!;
    const a = placeOffer(l.id, ATTACKER, 5)!;
    const b = placeOffer(l.id, "0x2222222222222222222222222222222222222222", 4)!;
    expect(getListing(l.id)?.topOfferEth).toBe(5);
    declineOffer(a.id);
    expect(getListing(l.id)?.topOfferEth).toBe(4);
    expect(b.status).toBe("active");
  });
  test("makeOffer rejects non-active listings and self-offers", () => {
    expect(makeOffer({ listingId: "ls-10", from: ATTACKER, amountEth: 1 })).toBeUndefined();
    expect(makeOffer({ listingId: "ls-1", from: DEMO_ADDRESS, amountEth: 9 })).toBeUndefined();
    expect(makeOffer({ listingId: "ls-1", from: ATTACKER, amountEth: -5 })).toBeUndefined();
    expect(makeOffer({ listingId: "ls-1", from: ATTACKER, amountEth: Infinity })).toBeUndefined();
  });
  test("resolveOffer accept transfers ownership and marks listing sold", () => {
    const offer = makeOffer({ listingId: "ls-1", from: ATTACKER, amountEth: 8 })!;
    const res = resolveOffer(offer.id, "accept");
    expect(res?.status).toBe("accepted");
    expect(getAgentById("ag-atlas")?.owner).toBe(ATTACKER);
    expect(getListing("ls-1")?.status).toBe("sold");
  });
  test("resolveOffer decline recomputes topOffer and does not transfer", () => {
    const offer = makeOffer({ listingId: "ls-1", from: ATTACKER, amountEth: 9 })!;
    expect(getListing("ls-1")?.topOfferEth).toBe(9);
    const res = resolveOffer(offer.id, "decline");
    expect(res?.status).toBe("declined");
    expect(getAgentById("ag-atlas")?.owner).toBe(DEMO_ADDRESS);
    expect(getListing("ls-1")?.topOfferEth).toBe(6.25);
  });
});

describe("licenses & transfers", () => {
  test("issueLicense validates type, revenue and agent status", () => {
    expect(issueLicense({ agentId: "ag-atlas", licensee: ATTACKER, type: "bogus" as never, scope: "x" })).toBeUndefined();
    expect(issueLicense({ agentId: "ag-atlas", licensee: ATTACKER, type: "personal", scope: "x", revenueEth: -1 })).toBeUndefined();
    expect(issueLicense({ agentId: "ag-atlas", licensee: ATTACKER, type: "personal", scope: "x", revenueEth: Infinity })).toBeUndefined();
    expect(issueLicense({ agentId: "ag-atlas", licensee: ATTACKER, type: "personal", scope: "x", revenueEth: 2 })).toBeDefined();
  });
  test("transferAgent moves ownership and appends provenance", () => {
    const before = getAgentById("ag-vega")!.provenance.length;
    const a = transferAgent("ag-vega", ATTACKER, "0xtx")!;
    expect(a.owner).toBe(ATTACKER);
    expect(a.provenance.length).toBe(before + 1);
  });
});

describe("transaction lifecycle", () => {
  test("resolveTxStatus is stable for confirmed transactions", () => {
    const tx = createTx({ kind: "mint", title: "t", from: ATTACKER });
    tx.createdAt = Date.now() - 10_000;
    const a = resolveTxStatus(tx);
    const b = resolveTxStatus(tx);
    expect(a.status).toBe("confirmed");
    expect(b.status).toBe("confirmed");
    expect(a.blockNumber).toBe(b.blockNumber);
    expect(a.gasGwei).toBe(b.gasGwei);
  });
});

describe("admin identity", () => {
  test("defaults to the demo wallet and is claimable once by the first connecting wallet", () => {
    expect(getAdminAddress().toLowerCase()).toBe(DEMO_ADDRESS.toLowerCase());
    expect(isAdminAddress(DEMO_ADDRESS)).toBe(true);
    expect(isAdminAddress(ATTACKER)).toBe(false);

    connectWallet(ATTACKER, 1, "demo", true);
    expect(getAdminAddress().toLowerCase()).toBe(ATTACKER.toLowerCase());
    expect(isAdminAddress(ATTACKER)).toBe(true);
    expect(isAdminAddress(DEMO_ADDRESS)).toBe(false);

    // a second wallet connecting later does not steal the admin role
    const OTHER = "0x2222222222222222222222222222222222222222";
    connectWallet(OTHER, 1, "demo", true);
    expect(isAdminAddress(ATTACKER)).toBe(true);
    expect(isAdminAddress(OTHER)).toBe(false);
  });

  test("SOVEREIGN_ADMIN_ADDRESS overrides the stored admin", () => {
    const override = "0x3333333333333333333333333333333333333333";
    const prev = process.env.SOVEREIGN_ADMIN_ADDRESS;
    process.env.SOVEREIGN_ADMIN_ADDRESS = override;
    try {
      expect(getAdminAddress().toLowerCase()).toBe(override);
      expect(isAdminAddress(override)).toBe(true);
      expect(isAdminAddress(DEMO_ADDRESS)).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.SOVEREIGN_ADMIN_ADDRESS;
      else process.env.SOVEREIGN_ADMIN_ADDRESS = prev;
    }
  });
});
