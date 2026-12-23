import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Minimal OpenAPI 3.1 description of the public API surface. */
export async function GET() {
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "Sovereign Agents API",
      version: "3.0.0",
      description:
        "Agent NFT infrastructure for the open metaverse. All endpoints are same-origin, rate-limited per IP (Redis-backed when configured, see X-RateLimit-* headers), and return RFC 7807 problem+json errors. Mutating requests must carry a matching Origin header (CSRF defense). Wallet sessions are created only after an EIP-191 signature over a single-use nonce. Transactions are recorded only after on-chain receipt verification.",
    },
    servers: [{ url: "/" }],
    tags: [
      { name: "agents" }, { name: "marketplace" }, { name: "social" },
      { name: "platform" }, { name: "ops" }, { name: "chain" },
    ],
    paths: {
      "/api/agents": {
        get: {
          tags: ["agents"], summary: "List agents",
          parameters: [
            { name: "q", in: "query", schema: { type: "string" }, description: "name/tagline substring" },
            { name: "status", in: "query", schema: { type: "string", enum: ["draft", "minted", "deployed"] } },
            { name: "owner", in: "query", schema: { type: "string" } },
          ],
          responses: { 200: { description: "Agent list" } },
        },
        post: { tags: ["agents"], summary: "Create agent draft", responses: { 200: { description: "Created agent" }, 400: { description: "Validation error" }, 401: { description: "Wallet session required" } } },
      },
      "/api/agents/{id}": { get: { tags: ["agents"], summary: "Get agent by id", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Agent" }, 404: { description: "Not found" } } } },
      "/api/search": { get: { tags: ["platform"], summary: "Global fuzzy search", parameters: [{ name: "q", in: "query", required: true, schema: { type: "string", minLength: 2 } }], responses: { 200: { description: "Grouped results" } } } },
      "/api/marketplace/listings": { get: { tags: ["marketplace"], summary: "List exchange listings", responses: { 200: { description: "Listings" } } } },
      "/api/marketplace/listings/{id}": { get: { tags: ["marketplace"], summary: "Get listing detail", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Listing" } } } },
      "/api/offers": {
        get: { tags: ["marketplace"], summary: "List offers", parameters: [{ name: "listingId", in: "query", schema: { type: "string" } }, { name: "status", in: "query", schema: { type: "string", enum: ["active", "accepted", "declined", "cancelled"] } }], responses: { 200: { description: "Offers" } } },
        post: { tags: ["marketplace"], summary: "Make an offer", responses: { 201: { description: "Offer created" }, 400: { description: "Validation error" } } },
        patch: { tags: ["marketplace"], summary: "Accept / decline / cancel an offer", responses: { 200: { description: "Updated offer" } } },
      },
      "/api/reviews": {
        get: { tags: ["social"], summary: "Agent reviews", parameters: [{ name: "agentId", in: "query", schema: { type: "string" } }], responses: { 200: { description: "Reviews + summary" } } },
        post: { tags: ["social"], summary: "Post a review (1-5 stars)", responses: { 201: { description: "Review created" } } },
        patch: { tags: ["social"], summary: "Mark review helpful", responses: { 200: { description: "Updated review" } } },
      },
      "/api/questions": {
        get: { tags: ["social"], summary: "Agent Q&A", parameters: [{ name: "agentId", in: "query", schema: { type: "string" } }, { name: "answered", in: "query", schema: { type: "boolean" } }], responses: { 200: { description: "Questions" } } },
        post: { tags: ["social"], summary: "Ask a question", responses: { 201: { description: "Question created" } } },
        patch: { tags: ["social"], summary: "Answer a question (agent owner only)", responses: { 200: { description: "Answered question" }, 401: { description: "Wallet session required" }, 403: { description: "Not the agent owner" } } },
      },
      "/api/watchlist": { get: { tags: ["marketplace"], summary: "Hydrate watched listings", parameters: [{ name: "ids", in: "query", schema: { type: "string" }, description: "comma-separated listing ids" }], responses: { 200: { description: "Listing + agent pairs" } } } },
      "/api/licenses": { get: { tags: ["marketplace"], summary: "License records", responses: { 200: { description: "Licenses" } } } },
      "/api/tx": { get: { tags: ["platform"], summary: "Recent transactions", responses: { 200: { description: "Transactions" } } } },
      "/api/tx/{hash}": { get: { tags: ["platform"], summary: "Transaction detail", parameters: [{ name: "hash", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Transaction" } } } },
      "/api/analytics": { get: { tags: ["platform"], summary: "Dashboard analytics", responses: { 200: { description: "Analytics bundle" } } } },
      "/api/activity": { get: { tags: ["platform"], summary: "Activity feed", responses: { 200: { description: "Events" } } } },
      "/api/notifications": {
        get: { tags: ["platform"], summary: "Notifications", responses: { 200: { description: "Notifications" } } },
        post: { tags: ["platform"], summary: "Mark all read (wallet session required)", responses: { 200: { description: "Marked read" }, 401: { description: "Wallet session required" } } },
      },
      "/api/announcements": {
        get: { tags: ["ops"], summary: "Active announcements", responses: { 200: { description: "Announcements" } } },
        post: { tags: ["ops"], summary: "Broadcast an announcement (admin only)", responses: { 201: { description: "Created" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } },
        patch: { tags: ["ops"], summary: "Toggle announcement active (admin only)", responses: { 200: { description: "Updated" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } },
      },
      "/api/feature-flags": {
        get: { tags: ["ops"], summary: "Feature flags", responses: { 200: { description: "Flags" } } },
        patch: { tags: ["ops"], summary: "Update flag enabled/rollout (admin only)", responses: { 200: { description: "Updated flag" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } },
      },
      "/api/moderation": {
        get: { tags: ["ops"], summary: "Moderation queue (admin only)", responses: { 200: { description: "Queue items" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } },
        post: { tags: ["ops"], summary: "File a moderation report", responses: { 201: { description: "Report created" } } },
        patch: { tags: ["ops"], summary: "Approve or reject item (admin only)", responses: { 200: { description: "Updated item" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } },
      },
      "/api/apikeys": {
        get: { tags: ["ops"], summary: "List API keys (admin only)", responses: { 200: { description: "Keys" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } },
        post: { tags: ["ops"], summary: "Create API key (admin only)", responses: { 201: { description: "Created key" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } },
        delete: { tags: ["ops"], summary: "Revoke API key (admin only)", responses: { 200: { description: "Revoked key" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } },
      },
      "/api/platform/config": {
        get: { tags: ["ops"], summary: "Platform config (fee, minting pause, isAdmin)", responses: { 200: { description: "Config" } } },
        patch: { tags: ["ops"], summary: "Update fee / minting pause (admin only)", responses: { 200: { description: "Updated config" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } },
      },
      "/api/audit": { get: { tags: ["ops"], summary: "Audit log (admin only)", responses: { 200: { description: "Audit entries" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } } },
      "/api/export": { get: { tags: ["ops"], summary: "CSV export (activity/audit/licenses/earnings)", parameters: [{ name: "type", in: "query", schema: { type: "string", enum: ["activity", "audit", "licenses", "earnings"] } }], responses: { 200: { description: "CSV file" }, 401: { description: "Wallet session required (earnings, audit, moderation)" }, 403: { description: "Admin role required (audit, moderation)" } } } },
      "/api/health": { get: { tags: ["platform"], summary: "Liveness, persistence (Postgres/Redis) and chain health probe", responses: { 200: { description: "Health payload" } } } },
      "/api/chain": { get: { tags: ["platform"], summary: "Active chain configuration (chain id, name, deployed contract addresses, indexer status)", responses: { 200: { description: "Chain config" } } } },
      "/api/chain/nonce": { post: { tags: ["platform"], summary: "Issue the next EIP-712 order nonce (wallet session required)", responses: { 200: { description: "{ nonce }" }, 401: { description: "Wallet session required" } } } },
      "/api/rpc": {
        get: { tags: ["platform"], summary: "RPC proxy info", responses: { 200: { description: "Chain id, name, deployed flag" } } },
        post: { tags: ["platform"], summary: "Same-origin JSON-RPC proxy (read methods + eth_sendRawTransaction only; eth_accounts/eth_requestAccounts are answered locally as [])", responses: { 200: { description: "JSON-RPC response" }, 403: { description: "Method not allowed" }, 413: { description: "Payload too large" } } },
      },
      "/api/wallet/nonce": { get: { tags: ["platform"], summary: "Issue a single-use SIWE-style sign-in nonce (stored in Redis when configured)", parameters: [{ name: "address", in: "query", required: true, schema: { type: "string" } }, { name: "chainId", in: "query", schema: { type: "integer" } }], responses: { 200: { description: "{ nonce, expiresAt, message }" }, 400: { description: "Invalid address" } } } },
      "/api/wallet/connect": {
        post: { tags: ["platform"], summary: "Create a wallet session (EIP-191 signature over the nonce message is mandatory)", responses: { 200: { description: "Session created (HttpOnly cookie)" }, 400: { description: "Invalid nonce/message" }, 401: { description: "Invalid signature" } } },
        delete: { tags: ["platform"], summary: "Clear the wallet session cookie", responses: { 200: { description: "Cleared" } } },
      },
      "/api/wallet/chain": { post: { tags: ["platform"], summary: "Switch the session chain id (only the active deployment chain is accepted)", responses: { 200: { description: "Updated" }, 400: { description: "Unsupported chain" }, 401: { description: "Wallet session required" } } } },
      "/api/wallet/balance": { get: { tags: ["platform"], summary: "Wallet balance read live from the configured chain (real RPC eth_getBalance)", responses: { 200: { description: "{ balanceEth, chainOk, blockNumber, wallet }" } } } },
      "/api/platform/mint-pause": { post: { tags: ["ops"], summary: "Confirm an on-chain AgentIdentityNFT.setMintingPaused tx (admin role; receipt + MintingPausedSet event verified)", responses: { 200: { description: "Updated" }, 400: { description: "Event mismatch / unverified" }, 401: { description: "Wallet session required" }, 403: { description: "Admin role required" } } } },
      "/api/admin/roles": {
        get: { tags: ["ops"], summary: "Admin role registry (RBAC: owner/admin/operator/viewer)", responses: { 200: { description: "Roles" } } },
        post: { tags: ["ops"], summary: "Grant or revoke an admin role (owner only; last owner protected)", responses: { 200: { description: "Updated roles" }, 401: { description: "Wallet session required" }, 403: { description: "Owner role required" }, 409: { description: "Conflict" } } },
      },
      "/api/agents/{id}/metadata": { get: { tags: ["agents"], summary: "ERC-721 token metadata JSON (served at the on-chain tokenURI)", parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Metadata" }, 404: { description: "Not found" } } } },
      "/api/agents/{id}/assets": {
        post: { tags: ["agents"], summary: "Upload a 3D asset (multipart: file) — real GLB/glTF/VRM/USDZ validation, optimization, thumbnail; owner only; max 50 MB", responses: { 201: { description: "Pipeline result with CIDs" }, 400: { description: "Bad request" }, 401: { description: "Wallet session required" }, 403: { description: "Not the owner" }, 413: { description: "Too large" }, 422: { description: "Validation failed" } } },
      },
      "/api/agents/{id}/assets-state": {
        get: { tags: ["agents"], summary: "Latest processed asset CIDs for an agent", responses: { 200: { description: "Asset state" } } },
        post: { tags: ["agents"], summary: "Record processed asset CIDs (owner only)", responses: { 200: { description: "Updated" } } },
      },
      "/api/ipfs/{cid}": { get: { tags: ["platform"], summary: "Content-addressed gateway: returns the blob stored for a CIDv1 (immutable cache header)", parameters: [{ name: "cid", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Blob bytes" }, 400: { description: "Invalid CID" }, 404: { description: "Not found" } } } },
      "/api/sample-asset": { get: { tags: ["platform"], summary: "Download a generated sample GLB for the 3D pipeline", responses: { 200: { description: "GLB bytes" } } } },
      "/api/metaverse/adapters": { get: { tags: ["platform"], summary: "Live adapter reachability check for a destination (real HTTP to platform API)", parameters: [{ name: "platformId", in: "query", required: true, schema: { type: "string" } }], responses: { 200: { description: "{ authenticated, detail, latencyMs }" }, 404: { description: "Platform not found" } } } },
      "/api/metrics": { get: { tags: ["platform"], summary: "Platform metrics snapshot", responses: { 200: { description: "Metrics" } } } },
    },
  };
  return NextResponse.json({ ...spec, components: { securitySchemes: { walletSession: { type: "apiKey", in: "cookie", name: "sa_session", description: "HMAC-SHA256 signed wallet session cookie issued by POST /api/wallet/connect. Admin routes require the session address to hold an admin role (owner/admin/operator/viewer). High-impact config changes by non-owner admins require a second-party approval by an owner." } } } }, { headers: { "Cache-Control": "no-store" } });
}
