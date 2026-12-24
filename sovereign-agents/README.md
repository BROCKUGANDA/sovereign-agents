# Sovereign Agents

Interoperable Agent NFT infrastructure and open metaverse marketplace by AI Azimara.
Live at **https://agents.aiazimara.com**.

Every agent has an identity. Every identity has verifiable provenance.

> Genesis origins, tier-driven VFX introductions, the verified runtime Arena and the Agent Passport are documented in [`docs/GENESIS_ARENA.md`](docs/GENESIS_ARENA.md). Resolved configuration defaults are in [`PROJECT_CONFIG_ADR.md`](PROJECT_CONFIG_ADR.md); verified acceptance status, implemented marketplace extensions and honest operational constraints live in [`docs/ROADMAP.md`](docs/ROADMAP.md); staging setup is in [`docs/STAGING.md`](docs/STAGING.md).

## What is in this repository

| Layer | Location | Notes |
|---|---|---|
| Next.js 16 web application | `sovereign-agents/` | App Router, React 19, TypeScript, Tailwind v4 |
| Solidity contract suite | `sovereign-agents/contracts/` | Foundry, OpenZeppelin 5.1 (ERC-721, ERC-1155, ERC-2981, EIP-712) |
| Automated tests | `sovereign-agents/tests/` (bun) · `sovereign-agents/contracts/test/` (forge) | 234 bun + 84 forge tests |
| Agent build context | `sovereign-agents/agent-ctx/` | Discovery, conventions, dashboard/admin/docs work records |
| Audit report | `sovereign-agents/AUDIT_REPORT.md` | Fullstack audit, verification evidence and spec gap analysis |
| Deployment config | `render.yaml` (repository root) | Render Blueprint (web service) |

## Web application

### Routes

- **Discovery**: `/`, `/explore`, `/agents`, `/agents/[agentId]`, `/collections`, `/collections/[collectionId]`, `/creators/[creatorId]`, `/compare`
- **Forge**: `/create`, `/create/identity`, `/create/appearance`, `/create/capabilities`, `/create/metadata`, `/create/review`
- **Studio**: `/studio`, `/studio/[agentId]`, `/studio/[agentId]/assets`, `/studio/[agentId]/permissions`, `/studio/[agentId]/runtime`
- **Marketplace**: `/marketplace`, `/marketplace/[listingId]`, `/marketplace/bundles`, `/marketplace/equipment`
- **Metaverse**: `/metaverse`, `/metaverse/destinations`, `/metaverse/deployments`
- **Dashboard**: `/dashboard`, `/dashboard/agents`, `/dashboard/collections`, `/dashboard/activity`, `/dashboard/earnings`, `/dashboard/licenses`, `/dashboard/favorites`, `/dashboard/watchlist`, `/dashboard/notifications`, `/dashboard/settings`
- **Admin**: `/admin`, `/admin/users`, `/admin/marketplace`, `/admin/contracts`, `/admin/genesis`, `/admin/integrations`, `/admin/audit`, `/admin/moderation`, `/admin/operations`
- **Genesis Protocol**: `/genesis`, `/genesis/create`, `/genesis/collections`, `/genesis/rarity`, `/genesis/history`, `/genesis/reveal/[agentId]`, `/agents/[agentId]/passport`
- **Agent Arena**: `/arena`, `/arena/worlds`, `/arena/worlds/[worldId]`, `/arena/challenges`, `/arena/challenges/[challengeId]`, `/arena/duels`, `/arena/duels/[matchId]`, `/arena/tournaments`, `/arena/tournaments/[tournamentId]`, `/arena/leaderboards`, `/arena/agents/[agentId]`, `/arena/training`, `/arena/developer`, `/arena/credentials`
- **Networks & legal**: `/networks`, `/changelog`, `/policies/cookies`, `/policies/privacy`
- **Docs & tools**: `/docs`, `/scan`, `/scan/[hash]`

### API

All routes under `/api` (JSON, `Cache-Control: no-store`):

- **Health/meta**: `GET /api/health`, `GET /api/metrics`, `GET /api/openapi`, `GET /api/platform/config`, `PATCH /api/platform/config`
- **Chain**: `GET /api/chain`, `POST /api/rpc` (JSON-RPC allowlist), `GET /api/sample-asset`, `GET|HEAD /api/ipfs/[cid]`, `GET /api/metaverse/adapters`, `POST /api/platform/mint-pause`, `GET /api/agents/[id]/metadata`, `GET|POST /api/agents/[id]/assets`, `GET|PUT /api/agents/[id]/assets-state`
- **Admin roles**: `GET|POST|DELETE /api/admin/roles`
- **Wallet/auth**: `GET /api/wallet/nonce`, `POST|DELETE /api/wallet/connect` (providers: `browser`, `devnet`, `metamask`, `coinbase`, `base-account`, `walletconnect`, `eip6963:<rdns>`, `injected`), `POST /api/wallet/disconnect`, `POST /api/wallet/chain`, `GET /api/wallet/balance`
- **Agents**: `GET|POST /api/agents`, `GET|PATCH /api/agents/[id]`, `GET|PUT /api/agents/[id]/memory`, `GET|POST|PATCH /api/agents/[id]/permissions`
- **Marketplace**: `GET|POST /api/marketplace/listings`, `GET|POST|DELETE /api/marketplace/listings/[id]`, `GET|POST /api/marketplace/bundles`, `GET|POST /api/marketplace/bundles/[id]`, `GET|POST /api/marketplace/equipment`, `GET|POST /api/marketplace/equipment/[id]`, `GET|POST|PATCH /api/offers`
- **Reputation & telemetry**: `GET /api/reputation`, `GET /api/reputation/[agentId]`, `POST /api/otlp/v1/traces`, `GET /api/otlp/status`
- **Economy**: `GET|POST /api/licenses`, `GET|POST /api/metaverse/deployments`, `GET|POST|PATCH /api/notifications`, `POST /api/notifications/read`, `GET /api/activity`, `GET /api/analytics`, `GET /api/platforms`, `GET /api/search`, `GET /api/watchlist`
- **Governance**: `GET|POST|PATCH /api/announcements`, `GET|POST|DELETE /api/apikeys`, `GET|PATCH /api/feature-flags`, `GET|POST|PATCH /api/moderation`, `GET /api/audit`, `GET /api/export`
- **Social**: `GET|POST|PATCH /api/reviews`, `GET|POST|PATCH /api/questions`
- **Transactions**: `GET|POST /api/tx`, `GET /api/tx/[hash]`
- **Multichain**: `GET /api/networks` (EVM + Starknet Cairo VM registry with live RPC status and official logos), `GET /api/prices`, `POST /api/rpc/[network]` (EVM allowlist + read-only Starknet `starknet_*` allowlist), `GET /api/wallet/nfts`, `GET /api/wallet/balance?network=`, `POST /api/wallet/chain`
- **Genesis**: `GET /api/genesis`, `GET /api/genesis/agents/[agentId]`, `POST /api/genesis/agents/[agentId]/presentation`, `GET|POST|PATCH /api/genesis/collections`, `GET|POST /api/genesis/templates`, `POST /api/agents/[id]/prepare-mint`, `GET /api/agents/[id]/passport`, `GET|POST /api/agents/[id]/genesis/complete`
- **Arena**: `GET /api/arena`, `GET|POST /api/arena/matches`, `GET /api/arena/matches/[id]`, `GET /api/arena/leaderboard`, `GET /api/arena/challenges`, `GET|POST /api/arena/tournaments`, `GET /api/arena/credentials`, `GET /api/arena/agents/[id]`, `POST /api/arena/verified`
- **Runtime & ownership**: `GET|POST /api/agents/[id]/runtime` (encrypted vault), `GET|POST|DELETE /api/agents/[id]/runtime-connection`, `GET|POST|DELETE /api/agents/[id]/grants`, `GET /api/ownership`, `GET|PUT /api/profile`, `GET /api/creators`, `PATCH /api/creators`, `GET|POST /api/equipment`

### Security

- Wallet sign-in with a one-time server nonce (Redis-backed, single-use) and EIP-191 signature verification (`viem`; smart-account ERC-1271 / ERC-6492 signatures are verified through `publicClient.verifyMessage`). Browser wallets use wagmi connectors: MetaMask, Coinbase Wallet, Base Account, WalletConnect (when `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` is set), every EIP-6963 announced extension wallet (Rabby, Phantom, Trust, Brave, OKX, Zerion, Rainbow…) and a plain injected fallback; the devnet connector signs with public Anvil test keys inside the browser. No unverified/simulated provider is accepted.
- HttpOnly, SameSite=Lax, HMAC-SHA256 signed session cookies (`sa_session`, 12h TTL). API routes resolve the acting wallet only from the signed cookie.
- CSRF origin enforcement, per-IP sliding-window rate limits, payload caps, WAF-lite pattern blocking, RFC 7807 problem+json errors, request-id tracing (`src/proxy.ts`).
- Strict CSP (including the MetaMask / Coinbase Wallet / Base Account / WalletConnect SDK origins), HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` (required by the Coinbase/Base popup SDKs), `Cross-Origin-Resource-Policy: same-origin` (`next.config.ts`).
- Role/ownership checks on every mutating API route; admin actions are written to the audit log.

### On-chain layer

The platform runs against a real EVM chain. On boot (`src/lib/chain/init.ts`) it deploys the seven contracts if no deployment is recorded, mints the seeded identities, and creates EIP-712 signed orders for active fixed-price listings. Every state-changing chain action is broadcast by the user's wallet (wagmi, `src/lib/chain/wagmi.ts`) and verified server-side from the on-chain receipt (sender, target, decoded event) — no hashes are fabricated. Events are indexed by `src/lib/chain/indexer.ts` (`eth_getLogs`) into Postgres.

The app's UI and contracts are the same for any EVM network; the default is a local Anvil devnet (chain ID 31337) launched by `scripts/start-prod.sh`. To target a public chain, set `CHAIN_MODE=external` plus the `RPC_URL`, `CHAIN_ID`, `CHAIN_NAME` and `DEPLOYER_PRIVATE_KEY` variables below (Sepolia 11155111, Base Sepolia 84532, Base Vibenet 84538453 and Polygon Amoy 80002 are already in the chain registry).

**Base Vibenet** (Base's experimental preview network, chain ID `84538453`) is registered as `base-vibenet` with its public RPC `https://rpc.vibes.base.org`, WebSocket `wss://rpc.vibes.base.org/ws`, explorer `https://chain.base.org/vibenet/explorer` and faucet `https://chain.base.org/vibenet/faucet`. No Alchemy key is needed for it; the registry resolves `publicRpc` directly (override with `RPC_URL_BASE_VIBENET`). Vibenet state may be reset without notice; it is a testnet preview, not a production chain.

Public read-only RPC is exposed at `/api/rpc` (allowlist: `eth_chainId`, `eth_blockNumber`, `eth_getBalance`, `eth_getCode`, `eth_getLogs`, `eth_call`, `eth_estimateGas`, `eth_gasPrice`, `eth_getTransactionReceipt`, `eth_getTransactionByHash`, `eth_sendRawTransaction`; `eth_accounts`/`eth_requestAccounts` return `[]`; signing/admin methods are rejected with 403).

### Data layer

- **PostgreSQL** (`pg`, `src/lib/pg.ts`): the application state document (`app_state`), `audit_log`, `onchain_events`, `indexer_state`, `chain_transactions`, `content_blobs` (CID-addressed metadata, manifests, thumbnails, models), `chain_state_snapshot` (Anvil state) and `admin_roles`. `initDb()` loads state at boot; writes are debounced and mirrored to a local JSON file (`SOVEREIGN_DATA_DIR`, default `./.data`).
- **Redis** (`ioredis`, `src/lib/redis.ts`): single-use SIWE nonces, distributed sliding-window rate limiting, cache invalidation and health. Falls back to in-memory when `REDIS_URL` is unset.
- When `DATABASE_URL` is unset the app falls back to the JSON file store only (local development).

### Content addressing

`src/lib/content.ts` computes real CIDv1 values with `multiformats` (dag-json `0x0129` for JSON, raw `0x55` for binaries) and serves blobs through `GET /api/ipfs/<cid>` with immutable caching. Blobs live in Postgres `content_blobs` (plus a local mirror); optional Pinata pinning when `PINATA_JWT` is set.

### 3D asset pipeline

`src/lib/assets/pipeline.ts` parses uploaded GLB/glTF/VRM with `@gltf-transform/core`, validates magic bytes, size (≤ 50 MB) and external references, optimizes (`resample`, `weld`, `dedup`, `prune`, `textureCompress` → webp), extracts materials/textures/animations/bounds, renders an SVG thumbnail to PNG with `sharp`, and writes a JSON manifest. USDZ is validated as a zip container. API: `POST /api/agents/[id]/assets` (owner only), `GET /api/agents/[id]/assets-state`, `GET /api/sample-asset`.

### Metaverse adapters

`src/lib/metaverse/adapters.ts` implements the `MetaverseAdapter` interface (`authenticate`, `validateAsset`, `deployAgent`, `getDeploymentStatus`, `removeDeployment`) against real platform HTTP APIs:

- **Hyperfy** (open-source metaverse server, `github.com/hyperfy-xyz/hyperfy`): live reachability via `GET /health` + `GET /api/world` (default world `https://play.hyperfy.xyz` for read-only probes; `HYPERFY_API_URL` / `HYPERFY_WORLD_URL` for your own world). Publishing uploads the agent's optimized asset with `POST /api/upload` (multipart `file`, hash-named `<sha256>.<ext>`) and returns the asset URL `https://<world>/assets/<sha256>.<ext>`. Requires `HYPERFY_API_URL` to be set before any upload.
- **Decentraland**: Catalyst `GET /about` / `<content>/status` reachability (default `https://peer-testing.decentraland.org`, overridden by `DECENTRALAND_CONTENT_URL` / `DECENTRALAND_CATALYST_URL`). Publishing a signed scene entity requires `DECENTRALAND_DEPLOY_API_URL` (`POST /deploy`, `GET /deploy/:id`); without it the adapter refuses honestly after verifying Catalyst.
- **Somnium Space**: official OpenAPI at `https://somniumspace.org/v3/openAPI/api` (`OPEN-API-KEY` header = `SOMNIUM_API_KEY`, `GET /Identity/online`). The public API is read-only for avatars/parcels/worlds — there is no publish endpoint, so deployments are refused honestly.
- **Voxels**: public read API `https://www.voxels.com/api/parcels.json?limit=1` (no key). Collection creation (`POST /api/collections`) requires a signed-in session token (`VOXELS_API_TOKEN`).
- **Hyperverse**: no public deployment API exists. It falls back to the generic adapter and is only usable when an operator sets `HYPERVERSE_API_URL` (`GET /health`, `POST /deployments`, `GET /deployments/:id`, `DELETE /deployments/:id`).
- **Spatial / any other destination**: generic adapter via `<PLATFORM>_API_URL` (e.g. `SPATIAL_API_URL`).

`src/lib/metaverse/status.ts` runs the real HTTP probes (`authenticate()`) and caches them for 20 s; the destinations catalog, `/api/platforms`, `/api/metrics` and admin console show measured reachability and latency. Deployment counts are derived from actual deployment records. Webhooks are verified with an HMAC signature. A deployment is recorded only when the adapter returns a real deployment id; otherwise the API returns 502 with the adapter's error.

### Admin authorization

Roles: `owner` (default for `SOVEREIGN_ADMIN_ADDRESS`), `admin`, `operator`, `viewer` (`src/lib/db.ts` `adminRoles`). `GET /api/admin/roles` lists roles; `POST /api/admin/roles` (owner only) grants/revokes. Non-owner admins cannot change platform config directly: `PATCH /api/platform/config` returns `202` with a pending approval that the owner approves (`approvals` in state).

### Environment variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | no | Canonical origin. Defaults to `https://agents.aiazimara.com`. |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | optional | WalletConnect Cloud project id (https://cloud.reown.com). When set, WalletConnect is offered in the Connect modal and opens the Reown AppKit QR modal; without it the other wallet connectors still work. |
| `SESSION_SECRET` | recommended | HMAC key for session cookies (min 16 chars). Falls back to a per-process random key. |
| `SOVEREIGN_DATA_DIR` | no | Directory for the local JSON mirror of the data store. Defaults to `./.data`. |
| `DATABASE_URL` | for Postgres | PostgreSQL connection string (Render Postgres). Falls back to JSON file store if unset. |
| `REDIS_URL` | for Redis | Redis/Valkey connection string (Render Key Value). Falls back to in-memory. |
| `RPC_URL` | for chain | EVM JSON-RPC URL (default `http://127.0.0.1:8545`). |
| `CHAIN_ID` | for chain | Chain ID (default `31337`). |
| `CHAIN_NAME` | no | Chain display name (default `Sovereign Devnet`). |
| `CHAIN_MODE` | no | `devnet` (launch/use local Anvil) or `external`. Default `devnet`. |
| `DEPLOYER_PRIVATE_KEY` | for chain deploy | Key that deploys the contract suite and seeds identities. Default is the public Anvil test key #0 (devnet only). |
| `NEXT_PUBLIC_CHAIN_ID` / `NEXT_PUBLIC_CHAIN_NAME` | no | Browser-visible chain labels (default `31337` / `Sovereign Devnet`). |
| `NEXT_PUBLIC_RPC_URL` | no | Browser RPC endpoint. Defaults to `/api/rpc`. |
| `SOVEREIGN_ADMIN_ADDRESS` | recommended | Wallet address that is the platform `owner` admin. |
| `PINATA_JWT` | no | If set, content is also pinned to Pinata. |
| `PORT` | no | Port to listen on (Render sets this; defaults to 3000). |
| `GENESIS_VOUCHER_PRIVATE_KEY` | production | EIP-712 voucher signer key matching `VOUCHER_SIGNER_ROLE` on `AgentIdentityNFTV2` (falls back to `DEPLOYER_PRIVATE_KEY`). |
| `PLATFORM_LLM_API_KEY` | optional | Platform-level fallback provider key for verified Arena runtimes. |
| `PLATFORM_LLM_BASE_URL` / `PLATFORM_LLM_MODEL` | optional | Default HTTPS OpenAI-compatible provider endpoint/model for runtime connections. |
| `EVALUATOR_PRIVATE_KEY_PEM` | recommended | Ed25519 key for signing credentials/evidence; otherwise a persisted key is generated under `<SOVEREIGN_DATA_DIR>/keys/`. |
| `SANDBOX_DOCKER_IMAGE` | optional | Enables the container-hardened JS sandbox executor; default is child-process permission model + VM isolation. |
| `HYPERFY_API_URL` / `HYPERFY_WORLD_URL` | optional | Your Hyperfy world URL (e.g. `https://world.example.com`). Required for asset uploads (`POST /api/upload`); without it Hyperfy reachability is probed on `https://play.hyperfy.xyz` read-only. |
| `HYPERFY_API_KEY` | optional | Bearer token passed to Hyperfy when a world requires authorization. |
| `DECENTRALAND_CONTENT_URL` | optional | Decentraland Catalyst content server. Default `https://peer-testing.decentraland.org/content`. |
| `DECENTRALAND_CATALYST_URL` | optional | Catalyst origin for `/about` health. Default derived from the content URL. |
| `DECENTRALAND_DEPLOY_API_URL` | optional | Publishing gateway for signed Decentraland entities (`POST /deploy`, `GET /deploy/:id`). Without it, deployment returns an honest configuration error after verifying Catalyst reachability. |
| `SOMNIUM_API_KEY` | optional | Somnium Space OpenAPI key (sent as the `OPEN-API-KEY` header). Without it the adapter reports the requirement. |
| `VOXELS_API_TOKEN` | optional | Voxels JWT session token (sent as `Authorization: Bearer`). Needed only for write routes such as `POST /api/collections`. |
| `HYPERVERSE_API_URL` | optional | No public Hyperverse API exists; setting this enables the generic HTTP deployment adapter (`GET /health`, `POST /deployments`, `GET /deployments/:id`, `DELETE /deployments/:id`). |
| `SPATIAL_API_URL` (or `<PLATFORM>_API_URL`) | optional | Generic HTTP deployment adapter base URL for Spatial or any other destination. |
| `OTEL_EXPORTER_OTLP_ENDPOINT` / `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | optional | OTLP collector endpoint. When unset the app exports traces to its own `/api/otlp/v1/traces` collector. |
| `OTEL_EXPORTER_OTLP_PROTOCOL` | optional | OTLP protocol; defaults to `http/json` for the built-in collector. The collector also accepts external OTLP/HTTP JSON exporters. |
| `ALCHEMY_API_KEY` | optional | Powers the multichain registry RPC probes (EVM Alchemy endpoints + Starknet `starknet-mainnet`/`starknet-sepolia` at `starknet/version/rpc/v0_10`). |
| `STARKNET_RPC_VERSION` | optional | Alchemy Starknet RPC version segment (default `v0_10`). |
| `RPC_URL_STARKNET` / `RPC_URL_STARKNET_SEPOLIA` | optional | Override the derived Alchemy Starknet JSON-RPC URLs. |
| `RPC_URL_BASE_VIBENET` | optional | Override the Base Vibenet public RPC (`https://rpc.vibes.base.org`). |
| `DEPLOYER_PRIVATE_KEY_BASE_VIBENET` | optional | Funded deployer key for deploying the contract suite to Base Vibenet (fund it from the Vibenet faucet). |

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
forge test                   # 84 tests: unit, fuzz, invariant, reentrancy, replay
PRIVATE_KEY=0x... forge script script/Deploy.s.sol --rpc-url $RPC_URL --broadcast
```

Deploy script env: `PRIVATE_KEY` (required), `ADMIN_ADDRESS`, `MINTER_ADDRESS`, `ROYALTY_RECEIVER`, `TREASURY_ADDRESS`, `DEFAULT_ROYALTY_BPS` (500), `MAX_ROYALTY_BPS` (1000), `PLATFORM_FEE_BPS` (250), `MAX_FEE_BPS` (1000), `FEE_DELAY_SECONDS` (172800).

### Contract deployment status

The seven contracts are compiled from `contracts/src`, exported (`scripts/export-artifacts.mjs` → `src/lib/chain/artifacts.json`) and deployed at server boot to the configured EVM RPC (`src/lib/chain/server.ts`). Deployment addresses are persisted in the data store (`db.chain`) and exposed via `GET /api/chain`. The local Anvil state is snapshotted to Postgres after verified transactions and restored on restart (`src/lib/chain/anvil-state.ts`).

## Deployment (Render)

`render.yaml` at the repository root defines the Render web service plus its Postgres database and Key Value store:

- Runtime: Node
- Root directory: `sovereign-agents`
- Build command: `bash scripts/download-anvil.sh && npm ci --include=dev && npm run build`
- Start command: `bash scripts/start-prod.sh` (launches Anvil on `127.0.0.1:8545`, then Next.js on `$PORT`)
- Health check: `/api/health`
- Region: Frankfurt
- Data: Render Postgres (`DATABASE_URL`) + Render Key Value (`REDIS_URL`)

Custom domain: `agents.aiazimara.com` (DNS CNAME in Cloudflare → the Render service hostname).
