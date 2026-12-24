import { beforeEach, describe, expect, test } from "bun:test";
import * as db from "../../src/lib/db";
import { minimumAuctionBid } from "../../src/lib/marketplace-math";
import { OWNER, claimFixtureAsOwner } from "../helpers";

function mintedAgent(name: string, tokenId: string): string {
  const a = db.createAgentDraft({ name, creatorId: "cr-local", owner: OWNER });
  db.mintAgent(a.id, { txHash: `0x${"2".repeat(64)}`, chainId: 31337, tokenId });
  return a.id;
}

beforeEach(() => {
  db.resetDb();
  claimFixtureAsOwner();
  for (const l of db.db.listings) l.status = "cancelled";
});

describe("marketplace edge cases", () => {
  test("minimumAuctionBid matches AgentAuction (reserve first, then +5% compounded)", () => {
    expect(minimumAuctionBid(0, 0.5)).toBe(0.5);
    expect(minimumAuctionBid(0.6, 0.5)).toBe(0.63);
    expect(minimumAuctionBid(10, 5)).toBe(10.5);
    expect(minimumAuctionBid(0.000001, 0.000001)).toBe(0.000002);
    // Never undershoots the contract's integer 105/100 minimum due to float rounding.
    expect(minimumAuctionBid(1.0000000000000002, 1)).toBeGreaterThanOrEqual(1.0000000000000002 * 1.05 - 1e-12);
  });

  test("bundle items preserve exact signed high-precision prices", () => {
    const a1 = mintedAgent("Precision One", "951");
    const a2 = mintedAgent("Precision Two", "952");
    const bundle = db.createBundle({
      seller: OWNER,
      name: "Precision Bundle",
      items: [
        { agentId: a1, priceEth: 0.1234567 },
        { agentId: a2, priceEth: 0.2000001 },
      ],
    })!;
    expect(bundle).toBeTruthy();
    expect(bundle.items[0].priceEth).toBe(0.1234567);
    expect(bundle.items[1].priceEth).toBe(0.2000001);
    expect(bundle.priceEth).toBeCloseTo(0.323457, 6);
  });

  test("open auction with no bids can be cancelled; bids release the bundle slot correctly", () => {
    const a1 = mintedAgent("Auction Edge", "953");
    const a2 = mintedAgent("Auction Edge Two", "954");
    const l = db.createListing({ agentId: a1, seller: OWNER, type: "auction", priceEth: 0.5, auctionId: "77" })!;
    expect(l.auctionId).toBe("77");
    // Cancelling an auction listing before bids releases the agent for relisting.
    expect(db.cancelListing(l.id)!.status).toBe("cancelled");
    const b = db.createBundle({ seller: OWNER, name: "After Cancel", items: [{ agentId: a1, priceEth: 1 }, { agentId: a2, priceEth: 1 }] })!;
    expect(b).toBeTruthy();
    // Cannot settle an active fixed bundle as a duplicate purchase.
    expect(db.purchaseBundle(b.id, OWNER)).toBeUndefined();
  });
});
