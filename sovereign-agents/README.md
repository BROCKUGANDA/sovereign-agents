# Sovereign Agents

Interoperable Agent NFT infrastructure and open metaverse marketplace by AI Azimara.
Live at **https://agents.aiazimara.com**.

Every agent has an identity. Every identity has verifiable provenance.

## What is in this repository

| Layer | Location | Notes |
|---|---|---|
| Next.js 16 web application | `sovereign-agents/` | App Router, React 19, TypeScript, Tailwind v4 |
| Solidity contract suite | `sovereign-agents/contracts/` | Foundry, OpenZeppelin 5.1 (ERC-721, ERC-1155, ERC-2981, EIP-712) |
| Automated tests | `sovereign-agents/tests/` (bun) · `sovereign-agents/contracts/test/` (forge) | 68 bun + 72 forge tests |
| Agent build context | `sovereign-agents/agent-ctx/` | Discovery, conventions, dashboard/admin/docs work records |
| Audit report | `sovereign-agents/AUDIT_REPORT.md` | Fullstack audit, verification evidence and spec gap analysis |
| Deployment config | `render.yaml` (repository root) | Render Blueprint (web service) |

## Web application

### Routes

- **Discovery**: `/`, `/explore`, `/agents`, `/agents/[agentId]`, `/collections`, `/collections/[collectionId]`, `/creators/[creatorId]`, `/compare`
- **Forge**: `/create`, `/create/identity`, `/create/appearance`, `/create/capabilities`, `/create/metadata`, `/create/review`
- **Studio**: `/studio`, `/studio/[agentId]`, `/studio/[agentId]/assets`, `/studio/[agentId]/permissions`
- **Marketplace**: `/marketplace`, `/marketplace/[listingId]`
- **Metaverse**: `/metaverse`, `/metaverse/destinations`, `/metaverse/deployments`
- **Dashboard**: `/dashboard`, `/dashboard/agents`, `/dashboard/collections`, `/dashboard/activity`, `/dashboard/earnings`, `/dashboard/licenses`, `/dashboard/favorites`, `/dashboard/watchlist`, `/dashboard/notifications`, `/dashboard/settings`
- **Admin**: `/admin`, `/admin/users`, `/admin/marketplace`, `/admin/contracts`, `/admin/integrations`, `/admin/audit`, `/admin/moderation`, `/admin/operations`
- **Docs & tools**: `/docs`, `/scan`, `/scan/[hash]`

### API

All routes under `/api` (JSON, `Cache-Control: no-store`):

- **Health/meta**: `GET /api/health`, `GET /api/metrics`, `GET /api/openapi`, `GET /api/platform/config`, `PATCH /api/platform/config`
- **Wallet/auth**: `GET /api/wallet/nonce`, `POST|DELETE /api/wallet/connect`, `POST /api/wallet/disconnect`, `POST /api/wallet/chain`, `GET /api/wallet/balance`
- **Agents**: `GET|POST /api/agents`, `GET|PATCH /api/agents/[id]`, `GET|PUT /api/agents/[id]/memory`, `GET|POST|PATCH /api/agents/[id]/permissions`
- **Marketplace**: `GET|POST /api/marketplace/listings`, `GET|POST|DELETE /api/marketplace/listings/[id]`, `GET|POST|PATCH /api/offers`
- **Economy**: `GET|POST /api/licenses`, `GET|POST /api/metaverse/deployments`, `GET|POST|PATCH /api/notifications`, `POST /api/notifications/read`, `GET /api/activity`, `GET /api/analytics`, `GET /api/platforms`, `GET /api/search`, `GET /api/watchlist`
- **Governance**: `GET|POST|PATCH /api/announcements`, `GET|POST|DELETE /api/apikeys`, `GET|PATCH /api/feature-flags`, `GET|POST|PATCH /api/moderation`, `GET /api/audit`, `GET /api/export`
- **Social**: `GET|POST|PATCH /api/reviews`, `GET|POST|PATCH /api/questions`
- **Transactions**: `GET|POST /api/tx`, `GET /api/tx/[hash]`

### Security

- Wallet sign-in with a one-time server nonce and EIP-191 signature verification (`viem`); simulated providers are labelled as such in the UI.
- HttpOnly, SameSite=Lax, HMAC-SHA256 signed session cookies (`sa_session`, 12h TTL). API routes resolve the acting wallet only from the signed cookie.
- CSRF origin enforcement, per-IP sliding-window rate limits, payload caps, WAF-lite pattern blocking, RFC 7807 problem+json errors, request-id tracing (`src/proxy.ts`).
- Strict CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP (`next.config.ts`).
- Role/ownership checks on every mutating API route; admin actions are written to the audit log.

### Data layer

The app persists to a JSON file via `src/lib/db.ts` (`SOVEREIGN_DATA_DIR`, default `./.data`).
On Render's ephemeral filesystem, data resets on restart/redeploy; `.data` is created on first write.

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | no | Canonical origin. Defaults to `https://agents.aiazimara.com`. |
| `SESSION_SECRET` | recommended | HMAC key for session cookies (min 16 chars). Falls back to a per-process random key. |
| `SOVEREIGN_DATA_DIR` | no | Directory for the JSON data store. Defaults to `./.data`. |
| `PORT` | no | Port to listen on (Render sets this; defaults to 3000). |

### Local development

```bash
cd sovereign-agents
npm install
npm run dev      # http://localhost:3000
npm run build && npm run start
npm run lint
npm test          # bun test (unit + API tests)
```

## Smart contracts

`sovereign-agents/contracts/` is a Foundry project compiled with Solc 0.8.24 and OpenZeppelin Contracts 5.1.0.

| Contract | Standard | Responsibility |
|---|---|---|
| `AgentIdentityNFT.sol` | ERC-721, ERC-2981, AccessControl | Agent identity tokens, authorized minting, royalty cap, emergency mint pause, max supply |
| `AgentAssetCollection.sol` | ERC-1155, ERC-1155Supply, ERC-2981, AccessControl | Equipment/wearable editions with per-edition supply caps, URI and compatibility labels |
| `AgentMarketplace.sol` | EIP-712, ReentrancyGuard, AccessControl | Signed sell orders with nonce/expiry/replay protection, atomic settlement, ERC-2981 royalties, capped platform fee |
| `AgentAuction.sol` | ReentrancyGuard, AccessControl | English auctions with escrowed bids, outbid refunds, royalty/fee settlement |
| `AgentLicenseRegistry.sol` | AccessControl | Commercial licenses independent of ownership: issue, revoke, expiry, exclusive conflict checks |
| `AgentDelegationRegistry.sol` | AccessControl | Scoped operator authority per token (`RUN`, `SPEAK`, `TRANSACT`, `DEPLOY`) with expiry and daily call budgets |
| `PlatformFeeManager.sol` | AccessControl | Timelocked (48h) platform fee + treasury changes, hard fee cap |

```bash
cd sovereign-agents/contracts
forge build
forge test                   # 72 tests: unit, fuzz, invariant, reentrancy, replay
PRIVATE_KEY=0x... forge script script/Deploy.s.sol --rpc-url $RPC_URL --broadcast
```

Deploy script env: `PRIVATE_KEY` (required), `ADMIN_ADDRESS`, `MINTER_ADDRESS`, `ROYALTY_RECEIVER`, `TREASURY_ADDRESS`, `DEFAULT_ROYALTY_BPS` (500), `MAX_ROYALTY_BPS` (1000), `PLATFORM_FEE_BPS` (250), `MAX_FEE_BPS` (1000), `FEE_DELAY_SECONDS` (172800).

### Contract deployment status

The contracts in this repository are tested on a local Foundry EVM only.
The running web application uses a simulated chain layer (clearly labelled in the UI): no transactions are broadcast and no funds move.
Production deployment requires deploying the contracts, verifying source, setting the addresses in `src/lib/catalog.ts` (`CONTRACTS`), and wiring a wallet/RPC provider.

## Deployment (Render)

`render.yaml` at the repository root defines the Render web service:

- Runtime: Node
- Root directory: `sovereign-agents`
- Build command: `npm ci --include=dev && npm run build`
- Start command: `npm run start` (Next.js binds `0.0.0.0:$PORT`)
- Health check: `/api/health`
- Region: Frankfurt

Custom domain: `agents.aiazimara.com` (DNS CNAME in Cloudflare → the Render service hostname).
