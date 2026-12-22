import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Minimal OpenAPI 3.1 description of the public API surface. */
export async function GET() {
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "Sovereign Agents API",
      version: "2.0.0",
      description:
        "Agent NFT infrastructure for the open metaverse. All endpoints are same-origin, rate-limited per IP (see X-RateLimit-* headers), and return RFC 7807 problem+json errors. Mutating requests must carry a matching Origin header (CSRF defense).",
    },
    servers: [{ url: "/" }],
    tags: [
      { name: "agents" }, { name: "marketplace" }, { name: "social" },
      { name: "platform" }, { name: "ops" },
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
        post: { tags: ["agents"], summary: "Create agent draft", responses: { 200: { description: "Created agent" }, 400: { description: "Validation error" } } },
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
        patch: { tags: ["social"], summary: "Answer a question", responses: { 200: { description: "Answered question" } } },
      },
      "/api/watchlist": { get: { tags: ["marketplace"], summary: "Hydrate watched listings", parameters: [{ name: "ids", in: "query", schema: { type: "string" }, description: "comma-separated listing ids" }], responses: { 200: { description: "Listing + agent pairs" } } } },
      "/api/licenses": { get: { tags: ["marketplace"], summary: "License records", responses: { 200: { description: "Licenses" } } } },
      "/api/tx": { get: { tags: ["platform"], summary: "Recent transactions", responses: { 200: { description: "Transactions" } } } },
      "/api/tx/{hash}": { get: { tags: ["platform"], summary: "Transaction detail", parameters: [{ name: "hash", in: "path", required: true, schema: { type: "string" } }], responses: { 200: { description: "Transaction" } } } },
      "/api/analytics": { get: { tags: ["platform"], summary: "Dashboard analytics", responses: { 200: { description: "Analytics bundle" } } } },
      "/api/activity": { get: { tags: ["platform"], summary: "Activity feed", responses: { 200: { description: "Events" } } } },
      "/api/notifications": { get: { tags: ["platform"], summary: "Notifications", responses: { 200: { description: "Notifications" } } } },
      "/api/announcements": {
        get: { tags: ["ops"], summary: "Active announcements", responses: { 200: { description: "Announcements" } } },
        post: { tags: ["ops"], summary: "Broadcast an announcement", responses: { 201: { description: "Created" } } },
        patch: { tags: ["ops"], summary: "Toggle announcement active", responses: { 200: { description: "Updated" } } },
      },
      "/api/feature-flags": {
        get: { tags: ["ops"], summary: "Feature flags", responses: { 200: { description: "Flags" } } },
        patch: { tags: ["ops"], summary: "Update flag enabled/rollout", responses: { 200: { description: "Updated flag" } } },
      },
      "/api/moderation": {
        get: { tags: ["ops"], summary: "Moderation queue", responses: { 200: { description: "Queue items" } } },
        patch: { tags: ["ops"], summary: "Approve or reject item", responses: { 200: { description: "Updated item" } } },
      },
      "/api/apikeys": {
        get: { tags: ["ops"], summary: "List API keys", responses: { 200: { description: "Keys" } } },
        post: { tags: ["ops"], summary: "Create API key", responses: { 201: { description: "Created key" } } },
        delete: { tags: ["ops"], summary: "Revoke API key", responses: { 200: { description: "Revoked key" } } },
      },
      "/api/export": { get: { tags: ["ops"], summary: "CSV export (activity/audit/licenses/earnings)", parameters: [{ name: "type", in: "query", schema: { type: "string", enum: ["activity", "audit", "licenses", "earnings"] } }], responses: { 200: { description: "CSV file" } } } },
      "/api/health": { get: { tags: ["platform"], summary: "Liveness & data health probe", responses: { 200: { description: "Health payload" } } } },
      "/api/metrics": { get: { tags: ["platform"], summary: "Platform metrics snapshot", responses: { 200: { description: "Metrics" } } } },
    },
  };
  return NextResponse.json(spec, { headers: { "Cache-Control": "no-store" } });
}
