/**
 * Minimal ABIs for the Sovereign Agents contract suite (contracts/src/*.sol).
 * Kept hand-written and narrow so only the functions/events the app uses are
 * exposed to viem.
 */

export const IDENTITY_ABI = [
  { type: "function", name: "mintWithVoucher", stateMutability: "nonpayable", inputs: [{ name: "voucher", type: "tuple", components: [{ name: "recipient", type: "address" }, { name: "agentIdHash", type: "bytes32" }, { name: "collectionIdHash", type: "bytes32" }, { name: "tier", type: "uint8" }, { name: "edition", type: "uint32" }, { name: "supplyCap", type: "uint32" }, { name: "collectionSupplyCap", type: "uint32" }, { name: "deadline", type: "uint256" }, { name: "nonce", type: "uint256" }] }, { name: "signature", type: "bytes" }, { name: "metadataURI", type: "string" }, { name: "royaltyReceiver", type: "address" }, { name: "royaltyBps", type: "uint96" }], outputs: [{ name: "tokenId", type: "uint256" }] },
  { type: "event", name: "GenesisMinted", inputs: [{ name: "tokenId", type: "uint256", indexed: true }, { name: "to", type: "address", indexed: true }, { name: "agentIdHash", type: "bytes32", indexed: true }, { name: "collectionIdHash", type: "bytes32", indexed: false }, { name: "tier", type: "uint8", indexed: false }, { name: "edition", type: "uint32", indexed: false }] },
  { type: "function", name: "mintOwn", stateMutability: "nonpayable", inputs: [{ name: "metadataURI", type: "string" }, { name: "royaltyReceiver", type: "address" }, { name: "royaltyBps", type: "uint96" }], outputs: [{ name: "tokenId", type: "uint256" }] },
  { type: "function", name: "mint", stateMutability: "nonpayable", inputs: [{ name: "to", type: "address" }, { name: "metadataURI", type: "string" }, { name: "royaltyReceiver", type: "address" }, { name: "royaltyBps", type: "uint96" }], outputs: [{ name: "tokenId", type: "uint256" }] },
  { type: "function", name: "ownerOf", stateMutability: "view", inputs: [{ name: "tokenId", type: "uint256" }], outputs: [{ name: "", type: "address" }] },
  { type: "function", name: "tokenURI", stateMutability: "view", inputs: [{ name: "tokenId", type: "uint256" }], outputs: [{ name: "", type: "string" }] },
  { type: "function", name: "royaltyInfo", stateMutability: "view", inputs: [{ name: "tokenId", type: "uint256" }, { name: "salePrice", type: "uint256" }], outputs: [{ name: "receiver", type: "address" }, { name: "royaltyAmount", type: "uint256" }] },
  { type: "function", name: "getApproved", stateMutability: "view", inputs: [{ name: "tokenId", type: "uint256" }], outputs: [{ name: "", type: "address" }] },
  { type: "function", name: "isApprovedForAll", stateMutability: "view", inputs: [{ name: "owner", type: "address" }, { name: "operator", type: "address" }], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "approve", stateMutability: "nonpayable", inputs: [{ name: "to", type: "address" }, { name: "tokenId", type: "uint256" }], outputs: [] },
  { type: "function", name: "setApprovalForAll", stateMutability: "nonpayable", inputs: [{ name: "operator", type: "address" }, { name: "approved", type: "bool" }], outputs: [] },
  { type: "function", name: "transferFrom", stateMutability: "nonpayable", inputs: [{ name: "from", type: "address" }, { name: "to", type: "address" }, { name: "tokenId", type: "uint256" }], outputs: [] },
  { type: "function", name: "safeTransferFrom", stateMutability: "nonpayable", inputs: [{ name: "from", type: "address" }, { name: "to", type: "address" }, { name: "tokenId", type: "uint256" }], outputs: [] },
  { type: "function", name: "nextTokenId", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "totalMinted", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "mintingPaused", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "setMintingPaused", stateMutability: "nonpayable", inputs: [{ name: "paused", type: "bool" }], outputs: [] },
  { type: "function", name: "setTokenMetadata", stateMutability: "nonpayable", inputs: [{ name: "tokenId", type: "uint256" }, { name: "metadataURI", type: "string" }], outputs: [] },
  { type: "function", name: "maxRoyaltyBps", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint96" }] },
  { type: "function", name: "name", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "string" }] },
  { type: "function", name: "symbol", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "string" }] },
  { type: "event", name: "IdentityMinted", inputs: [{ name: "tokenId", type: "uint256", indexed: true }, { name: "to", type: "address", indexed: true }, { name: "metadataURI", type: "string", indexed: false }, { name: "royaltyReceiver", type: "address", indexed: false }, { name: "royaltyBps", type: "uint96", indexed: false }] },
  { type: "event", name: "Transfer", inputs: [{ name: "from", type: "address", indexed: true }, { name: "to", type: "address", indexed: true }, { name: "tokenId", type: "uint256", indexed: true }] },
  { type: "event", name: "MintingPausedSet", inputs: [{ name: "paused", type: "bool", indexed: false }] },
] as const;

export const MARKETPLACE_ABI = [
  { type: "function", name: "fillOrder", stateMutability: "payable", inputs: [{ name: "order", type: "tuple", components: [{ name: "seller", type: "address" }, { name: "tokenId", type: "uint256" }, { name: "paymentToken", type: "address" }, { name: "price", type: "uint256" }, { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" }] }, { name: "signature", type: "bytes" }], outputs: [] },
  { type: "function", name: "cancelOrder", stateMutability: "nonpayable", inputs: [{ name: "nonce", type: "uint256" }, { name: "tokenId", type: "uint256" }], outputs: [] },
  { type: "function", name: "hashOrder", stateMutability: "view", inputs: [{ name: "order", type: "tuple", components: [{ name: "seller", type: "address" }, { name: "tokenId", type: "uint256" }, { name: "paymentToken", type: "address" }, { name: "price", type: "uint256" }, { name: "nonce", type: "uint256" }, { name: "deadline", type: "uint256" }] }], outputs: [{ name: "", type: "bytes32" }] },
  { type: "function", name: "orderUsed", stateMutability: "view", inputs: [{ name: "seller", type: "address" }, { name: "nonce", type: "uint256" }], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "platformFeeBps", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint96" }] },
  { type: "function", name: "treasury", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "address" }] },
  { type: "function", name: "nft", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "address" }] },
  { type: "function", name: "domainSeparator", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "bytes32" }] },
  { type: "event", name: "OrderFilled", inputs: [{ name: "orderHash", type: "bytes32", indexed: true }, { name: "seller", type: "address", indexed: true }, { name: "buyer", type: "address", indexed: true }, { name: "tokenId", type: "uint256", indexed: false }, { name: "price", type: "uint256", indexed: false }, { name: "royaltyAmount", type: "uint256", indexed: false }, { name: "royaltyReceiver", type: "address", indexed: false }, { name: "feeAmount", type: "uint256", indexed: false }] },
  { type: "event", name: "OrderCancelled", inputs: [{ name: "seller", type: "address", indexed: true }, { name: "tokenId", type: "uint256", indexed: false }, { name: "nonce", type: "uint256", indexed: false }] },
] as const;

export const LICENSE_ABI = [
  { type: "function", name: "issueLicense", stateMutability: "nonpayable", inputs: [{ name: "tokenId", type: "uint256" }, { name: "licensee", type: "address" }, { name: "licenseType", type: "uint8" }, { name: "scope", type: "string" }, { name: "expiresAt", type: "uint64" }], outputs: [{ name: "licenseId", type: "uint256" }] },
  { type: "function", name: "revokeLicense", stateMutability: "nonpayable", inputs: [{ name: "licenseId", type: "uint256" }], outputs: [] },
  { type: "function", name: "isLicensed", stateMutability: "view", inputs: [{ name: "tokenId", type: "uint256" }, { name: "licensee", type: "address" }, { name: "licenseType", type: "uint8" }], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "nextLicenseId", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "licenses", stateMutability: "view", inputs: [{ name: "", type: "uint256" }], outputs: [{ name: "tokenId", type: "uint256" }, { name: "issuer", type: "address" }, { name: "licensee", type: "address" }, { name: "licenseType", type: "uint8" }, { name: "scope", type: "string" }, { name: "issuedAt", type: "uint64" }, { name: "expiresAt", type: "uint64" }, { name: "revoked", type: "bool" }] },
  { type: "event", name: "LicenseIssued", inputs: [{ name: "licenseId", type: "uint256", indexed: true }, { name: "tokenId", type: "uint256", indexed: true }, { name: "licensee", type: "address", indexed: true }, { name: "licenseType", type: "uint8", indexed: false }, { name: "expiresAt", type: "uint64", indexed: false }, { name: "scope", type: "string", indexed: false }] },
  { type: "event", name: "LicenseRevoked", inputs: [{ name: "licenseId", type: "uint256", indexed: true }, { name: "tokenId", type: "uint256", indexed: true }] },
] as const;

export const DELEGATION_ABI = [
  { type: "function", name: "delegate", stateMutability: "nonpayable", inputs: [{ name: "tokenId", type: "uint256" }, { name: "operator", type: "address" }, { name: "scopes", type: "uint8" }, { name: "budgetCallsPerDay", type: "uint256" }, { name: "expiresAt", type: "uint256" }], outputs: [] },
  { type: "function", name: "revoke", stateMutability: "nonpayable", inputs: [{ name: "tokenId", type: "uint256" }, { name: "operator", type: "address" }], outputs: [] },
  { type: "function", name: "canOperate", stateMutability: "view", inputs: [{ name: "tokenId", type: "uint256" }, { name: "operator", type: "address" }, { name: "scope", type: "uint8" }], outputs: [{ name: "", type: "bool" }] },
  { type: "function", name: "delegations", stateMutability: "view", inputs: [{ name: "", type: "uint256" }, { name: "", type: "address" }], outputs: [{ name: "scopes", type: "uint8" }, { name: "budgetCallsPerDay", type: "uint256" }, { name: "expiresAt", type: "uint256" }, { name: "active", type: "bool" }] },
  { type: "function", name: "operatorsOf", stateMutability: "view", inputs: [{ name: "tokenId", type: "uint256" }], outputs: [{ name: "", type: "address[]" }] },
  { type: "event", name: "Delegated", inputs: [{ name: "tokenId", type: "uint256", indexed: true }, { name: "operator", type: "address", indexed: true }, { name: "scopes", type: "uint8", indexed: false }, { name: "budgetCallsPerDay", type: "uint256", indexed: false }, { name: "expiresAt", type: "uint256", indexed: false }] },
  { type: "event", name: "Revoked", inputs: [{ name: "tokenId", type: "uint256", indexed: true }, { name: "operator", type: "address", indexed: true }] },
] as const;

export const AUCTION_ABI = [
  { type: "function", name: "createAuction", stateMutability: "nonpayable", inputs: [{ name: "tokenId", type: "uint256" }, { name: "reservePrice", type: "uint256" }, { name: "duration", type: "uint64" }], outputs: [{ name: "auctionId", type: "uint256" }] },
  { type: "function", name: "placeBid", stateMutability: "payable", inputs: [{ name: "auctionId", type: "uint256" }], outputs: [] },
  { type: "function", name: "cancelAuction", stateMutability: "nonpayable", inputs: [{ name: "auctionId", type: "uint256" }], outputs: [] },
  { type: "function", name: "settleAuction", stateMutability: "nonpayable", inputs: [{ name: "auctionId", type: "uint256" }], outputs: [] },
  { type: "function", name: "nextAuctionId", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "auctions", stateMutability: "view", inputs: [{ name: "", type: "uint256" }], outputs: [{ name: "seller", type: "address" }, { name: "tokenId", type: "uint256" }, { name: "reservePrice", type: "uint256" }, { name: "highestBid", type: "uint256" }, { name: "highestBidder", type: "address" }, { name: "endsAt", type: "uint64" }, { name: "settled", type: "bool" }, { name: "cancelled", type: "bool" }] },
  { type: "event", name: "AuctionCreated", inputs: [{ name: "auctionId", type: "uint256", indexed: true }, { name: "seller", type: "address", indexed: true }, { name: "tokenId", type: "uint256", indexed: true }, { name: "reservePrice", type: "uint256", indexed: false }, { name: "endsAt", type: "uint64", indexed: false }] },
  { type: "event", name: "BidPlaced", inputs: [{ name: "auctionId", type: "uint256", indexed: true }, { name: "bidder", type: "address", indexed: true }, { name: "amount", type: "uint256", indexed: false }] },
  { type: "event", name: "AuctionSettled", inputs: [{ name: "auctionId", type: "uint256", indexed: true }, { name: "winner", type: "address", indexed: true }, { name: "amount", type: "uint256", indexed: false }, { name: "royaltyAmount", type: "uint256", indexed: false }, { name: "feeAmount", type: "uint256", indexed: false }] },
] as const;

export const FEES_ABI = [
  { type: "function", name: "feeBps", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint96" }] },
  { type: "function", name: "treasury", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "address" }] },
  { type: "function", name: "maxFeeBps", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint96" }] },
] as const;

export const ASSETS_ABI = [
  { type: "function", name: "createEdition", stateMutability: "nonpayable", inputs: [{ name: "maxSupply", type: "uint256" }, { name: "uri_", type: "string" }, { name: "compatibility", type: "string" }, { name: "to", type: "address" }, { name: "royaltyReceiver", type: "address" }, { name: "royaltyBps", type: "uint96" }, { name: "initialAmount", type: "uint256" }], outputs: [{ name: "editionId", type: "uint256" }] },
  { type: "function", name: "nextEditionId", stateMutability: "view", inputs: [], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "balanceOf", stateMutability: "view", inputs: [{ name: "account", type: "address" }, { name: "id", type: "uint256" }], outputs: [{ name: "", type: "uint256" }] },
  { type: "function", name: "uri", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ name: "", type: "string" }] },
  { type: "event", name: "EditionCreated", inputs: [{ name: "editionId", type: "uint256", indexed: true }, { name: "maxSupply", type: "uint256", indexed: false }, { name: "uri", type: "string", indexed: false }, { name: "compatibility", type: "string", indexed: false }, { name: "royaltyReceiver", type: "address", indexed: false }, { name: "royaltyBps", type: "uint96", indexed: false }] },
] as const;
