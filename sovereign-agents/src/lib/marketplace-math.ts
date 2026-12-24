/** Marketplace numeric helpers shared by UI and API validation. */

/**
 * Minimum ETH bid accepted by `AgentAuction.placeBid`.
 * Contract rule: first bid must cover the reserve; later bids must be at least
 * `highestBid * 105 / 100` (we round up to 6 decimals to avoid float undershoot).
 */
export function minimumAuctionBid(topBidEth: number, reserveEth: number): number {
  if (!Number.isFinite(reserveEth) || reserveEth <= 0) return 0;
  if (!(topBidEth > 0)) return roundUp6(reserveEth);
  return roundUp6(topBidEth * 1.05);
}

function roundUp6(v: number): number {
  return Math.ceil(v * 1e6 - 1e-6) / 1e6;
}
