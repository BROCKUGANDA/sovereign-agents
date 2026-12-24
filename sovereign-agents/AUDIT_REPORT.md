# Sovereign Agents â€” Fullstack Audit, On-Chain Integration & Spec Gap Report

**Product:** Sovereign Agents (AI Azimara) Â· **Domain:** https://agents.aiazimara.com
**Source:** https://github.com/BROCKUGANDA/sovereign-agents
**Render service:** `srv-dcli8j6c6qcc73dcvcig` (`sovereign-agents`, Frankfurt, starter, health check `/api/health`)
**Render Postgres:** `dpg-dclp9btbedkc738bro10-a` (`sovereign-agents-db`)
**Render Key Value:** `red-dclp9g7lk1mc73bld9i0` (`sovereign-agents-kv`, 256mb, allkeys_lru)
**Report date:** 2026-12-23

> **2026-12-24 status update:** see [`docs/ROADMAP.md`](docs/ROADMAP.md) for the current acceptance record and implemented extensions. The interactive wallet-flow acceptance (connect â†’ Forge â†’ V2 voucher mint â†’ transfer â†’ fixed-price listing â†’ purchase â†’ Studio asset processing â†’ Decentraland reachability + gateway-stub deploy â†’ auction create/bid/settle/cancel) passed through the live UI with zero console/page errors. Test counts are now 234 bun + 84 forge. Bundles, equipment marketplace (vault ledger), deterministic algorithmic reputation, staging blueprint/smoke script and a built-in OTLP collector were added; remaining operational constraints are stated honestly in the roadmap.

---

## 1. Executive summary

The application is a Next.js 16 web app covering the master PRD surface (discovery, Identity Forge, 3D studio, marketplace, licensing, metaverse deployment, dashboard, admin console, docs, scan) with a real server-side domain layer, signed wallet sessions and the full Solidity contract suite **deployed to a live EVM chain and wired end to end**.

### 1.1 What is real

| Area | State |
|---|---|
| UI, routing, discovery, forge wizard, studio, marketplace, licensing, deployments, dashboard, admin, docs, scan | **Implemented** (44 pages, 37 API route handlers) |
| Wallet auth | **Real** EIP-191 signature over a single-use SIWE-style nonce (nonces in Redis when configured). No unverified/simulated provider is accepted. Browser wallets connect through wagmi/viem; devnet accounts sign in-browser with public Anvil test keys. |
| Smart contracts | **Compiled, tested and deployed at runtime to a live EVM chain** (Anvil devnet, chain ID 31337). 7 contracts deployed on boot; addresses persisted in Postgres (`db.chain`) and served by `/api/chain`. |
| On-chain transactions | **Real**. Mint (`mintOwn`), transfer (`transferFrom`), approve (`approve`), sell order signing (EIP-712 `Order`), buy (`fillOrder`), cancel order (`cancelOrder`), license (`issueLicense`), delegation (`delegate`/`revoke`), mint pause (`setMintingPaused`) are broadcast by the user's wallet via wagmi and verified by the server from the on-chain receipt (sender, target contract, decoded events). No hashes are fabricated. |
| Persistence | **PostgreSQL** (`app_state` JSONB document, `onchain_events`, `indexer_state`, `content_blobs`, `chain_state_snapshot`, `admin_roles`) via `pg`, with a local JSON mirror fallback when `DATABASE_URL` is unset. |
| Cache / coordination | **Redis** (Render Key Value / Valkey 8) via `ioredis`: SIWE nonces, distributed rate limiter, cache invalidation, health. Falls back to in-memory when `REDIS_URL` is unset. |
| 3D asset pipeline | **Real**: `@gltf-transform/core` + `@gltf-transform/functions` parse GLB/glTF/VRM, validate size/magic bytes/external refs, optimize (`resample`, `weld`, `dedup`, `prune`, `textureCompress`â†’webp), extract materials/textures/animations/bounds; `sharp` renders the SVG thumbnail to PNG; JSON manifest. USDZ is validated as a zip container and stored/manifested. Studio UI shows the real stats and a material/bloom/animation tuning panel. |
| Content addressing | **Real CIDv1** (`multiformats`): dag-json codec `0x0129` for JSON metadata/manifests, raw `0x55` for binaries. Blobs stored in Postgres (`content_blobs.data`) and a local mirror, served by `GET /api/ipfs/<cid>` with immutable cache headers. |
| Metaverse adapters | **Real HTTP adapter framework** (`src/lib/metaverse/adapters.ts`): Hyperfy (`/health`, `/api/world`, `POST /api/upload`), Decentraland Catalyst reachability (`/about`, `/status`), Somnium Space OpenAPI (`/Identity/online`, `OPEN-API-KEY`), Voxels public API (`/api/parcels.json`, `POST /api/collections`), Hyperverse/generic HTTP adapters configured by `*_API_URL`, HMAC webhook signature verification. Live probes cached 20 s by `src/lib/metaverse/status.ts`; HMAC webhooks; no fabricated URLs or versions. A deployment is recorded only when the adapter returns a real deployment id; otherwise the API returns an honest 502. |
| Event indexer | **Real**: `src/lib/chain/indexer.ts` polls `eth_getLogs` for all contract events and stores them in Postgres `onchain_events` (started from `instrumentation.ts`). |
| Admin authorization | **RBAC** (`owner`/`admin`/`operator`/`viewer` roles in `db.adminRoles`), two-person approval for non-owner config changes (`/api/platform/config` returns 202 pending; owner approves), `/api/admin/roles`. On-chain mint pause verified through `MintingPausedSet`. |
| Buy confirmation | **Dedicated dialog** (`src/components/marketplace/buy-confirm.tsx`) showing seller/token/price/royalty/fee/proceeds, signing `fillOrder` and awaiting on-chain confirmation. |
| Stack | TanStack Query (all `useApi` calls), Radix Dialog (`Modal`), Zod (`parseWithSchema` on wallet/config/roles/listings/tx/assets-state), wagmi v3 + viem, `@vercel/otel` OpenTelemetry registration in `instrumentation.ts`, GitHub Actions CI (`.github/workflows/ci.yml`). |

### 1.2 Chain & testnet decision

Sepolia PoW/test faucets require interactive captchas (Cloudflare Turnstile / hCaptcha) and there are no user-supplied testnet keys, so a funded public-testnet deployment is not possible autonomously. The platform therefore runs a **real local EVM devnet (Anvil, chain ID 31337)** with the real contracts deployed to it, and the same code works against any EVM RPC by setting `RPC_URL`/`DEPLOYER_PRIVATE_KEY`/`CHAIN_ID` (Sepolia chain ID 11155111 is already listed in `CHAINS`).

On Render the devnet Anvil node is launched by `scripts/start-prod.sh` (`anvil --chain-id 31337 --no-request-size-limit`), the anvil binary is downloaded during the build (`scripts/download-anvil.sh`, Foundry v1.8.5), and chain state is snapshotted to Postgres (`chain_state_snapshot`) and restored on boot (`src/lib/chain/anvil-state.ts`).

### 1.3 Listings / offers model

- A listing for a fixed-price sale carries an **EIP-712 sell order** signed by the seller (`AgentMarketplace.Order`) and verified server-side (`src/lib/chain/orders.ts`) against the current on-chain owner and nonce state. Buying executes `fillOrder`, which settles royalty (ERC-2981), platform fee and seller proceeds atomically and transfers the NFT.
- Offers remain off-chain signed intents; **accepting an offer requires a verified on-chain ERC-721 transfer** to the offerer, which the server checks before marking the offer accepted (`/api/offers` PATCH verifies the `Transfer` event).
- Auctions: the `AgentAuction` contract is deployed, tested and wired into the UI (create, bid, settle, cancel) with `AuctionCreated` / `BidPlaced` / `AuctionSettled` / `AuctionCancelled` receipt verification. Interactive acceptance covered all four operations through the live UI.

### 1.4 Known limits (honest)

- The devnet uses publicly known Anvil test keys â€” no real value; this is a devnet, not a public testnet.
- Metaverse destinations: **Hyperfy** (`github.com/hyperfy-xyz/hyperfy`) is the real open-source destination — reachability uses `GET /health` + `GET /api/world` (default `https://play.hyperfy.xyz`, read-only), and publishing uploads the optimized asset via `POST /api/upload` when `HYPERFY_API_URL` points at an operator's own world. **Decentraland** Catalyst reachability is live (`https://peer-testing.decentraland.org` by default); publishing a signed scene entity requires `DECENTRALAND_DEPLOY_API_URL` plus a signer with LAND/NAME or third-party authorization. **Somnium Space** uses its official OpenAPI (`https://somniumspace.org/v3/openAPI/api`, `SOMNIUM_API_KEY` → `OPEN-API-KEY`); the public API has no publish endpoint, so deployment is refused honestly. **Voxels** public read API works without a key; writes (`POST /api/collections`) need `VOXELS_API_TOKEN`. **Hyperverse** has no public API and its catalog row was retired; the generic HTTP adapter is available only when `HYPERVERSE_API_URL` is supplied. **Spatial** uses the generic adapter via `SPATIAL_API_URL`. No fabricated API base URLs or static adapter versions remain.
- External IPFS pinning is used only when `PINATA_JWT` is configured; otherwise CIDs are served by the app's own gateway.
- The admin console still shows some static summaries (e.g. seeded analytics constants) alongside live data.

---

## 2. Changes made

### 2.1 Real on-chain contracts + removal of the simulated chain (commit `e590a2f`)

| Change | Files |
|---|---|
| Contracts deployed to a live EVM chain at server boot; deployment persisted in state/Postgres | `src/lib/chain/server.ts`, `src/lib/chain/init.ts`, `src/lib/chain/bootstrap.ts`, `scripts/deploy-chain.ts` |
| `AgentIdentityNFT`: added `mintOwn` (self-service mint) and `setTokenMetadata`; Foundry tests | `contracts/src/AgentIdentityNFT.sol`, `contracts/test/AgentIdentityNFT.t.sol` |
| Compiled ABI + bytecode exported for runtime deployment | `scripts/export-artifacts.mjs`, `src/lib/chain/artifacts.json` |
| Seeded non-draft agents minted on-chain at bootstrap; active fixed-price listings get signed EIP-712 orders | `src/lib/chain/bootstrap.ts` |
| `/api/tx` no longer simulates: it accepts a real hash and verifies the receipt (sender, target, decoded event) before applying state | `src/app/api/tx/route.ts`, `src/lib/chain/tx-service.ts` |
| Receipt verification + event decoding helpers | `src/lib/chain/server.ts` |
| Browser wallet integration via wagmi v3 (injected + devnet connectors), EIP-1193 devnet provider using Anvil test keys | `src/lib/chain/wagmi.ts`, `src/lib/chain/devnet-provider.ts`, `src/lib/chain/devnet.ts` |
| `ConnectModal` requires a signature for every provider; no demo/email/walletconnect simulated sessions | `src/components/wallet/connect-modal.tsx`, `src/app/api/wallet/connect/route.ts` |
| Real wallet balance from RPC (`eth_getBalance`) | `src/app/api/wallet/balance/route.ts` |
| `TransactionFlow` broadcasts via `request.send()` (wagmi contract writes) and polls `/api/tx` for receipt verification | `src/components/wallet/tx-flow.tsx` |
| Forge mint calls `mintOwn` with metadata URI `/api/agents/[id]/metadata` | `src/components/forge/step-review.tsx`, `src/app/api/agents/[id]/metadata/route.ts` |
| List flow approves marketplace on-chain + signs EIP-712 order; API verifies order signature/owner/nonce | `src/components/discovery/agent-actions.tsx`, `src/app/api/marketplace/listings/route.ts`, `src/lib/chain/orders.ts` |
| Buy flow uses dedicated `BuyConfirmModal` that calls `fillOrder` | `src/components/marketplace/buy-confirm.tsx`, `src/components/marketplace/trade-panel.tsx` |
| Transfer (agent page + dashboard), accept offer (transfers token), license issuance (`issueLicense`), delegation (`delegate`/`revoke`) all broadcast on-chain and are verified server-side | `agent-actions.tsx`, `my-agents.tsx`, `offers-panel.tsx`, `licenses-desk.tsx`, `permissions-console.tsx`, `api/offers/route.ts`, `api/licenses/route.ts`, `api/agents/[id]/permissions/route.ts` |
| Admin contracts view uses live deployed addresses and on-chain mint pause (`setMintingPaused` + `MintingPausedSet` verification) | `src/components/admin/contracts-view.tsx`, `src/app/api/platform/mint-pause/route.ts` |
| Public JSON-RPC proxy `/api/rpc` (read methods + `eth_sendRawTransaction`; `eth_accounts`/`eth_requestAccounts` answered locally as `[]`; signing/admin methods blocked) | `src/app/api/rpc/route.ts` |
| Runtime chain config endpoint `/api/chain`, client config loader, chain registry | `src/app/api/chain/route.ts`, `src/lib/chain/client-config.ts`, `src/lib/chain/registry.ts` |
| On-chain event indexer | `src/lib/chain/indexer.ts` |
| Anvil state snapshot/restore via Postgres | `src/lib/chain/anvil-state.ts` |
| Production start script (launches anvil then next) and build-time anvil download | `scripts/start-prod.sh`, `scripts/download-anvil.sh` |
| Removed static fake contract addresses from catalog; docs show live addresses | `src/lib/catalog.ts`, `src/components/docs/docs-view.tsx` |

### 2.2 Postgres + Redis persistence (commit `e590a2f`)

| Change | Files |
|---|---|
| PostgreSQL pool, idempotent schema (tables: `app_state`, `audit_log`, `onchain_events`, `indexer_state`, `chain_transactions`, `content_blobs`, `chain_state_snapshot`, `admin_roles`), load/save/health | `src/lib/pg.ts` |
| Redis client (ioredis), single-use nonces, distributed sliding-window rate limiter, JSON cache, health | `src/lib/redis.ts` |
| `db.ts`: `initDb()` loads state from Postgres at boot, debounced writes write file mirror + Postgres upsert, `flushPersistence()`, `persistenceStatus()` | `src/lib/db.ts` |
| Nonces use Redis (`issueNonceShared`/`consumeNonceShared`) with memory fallback | `src/lib/session.ts` |
| Middleware rate limiter uses Redis when connected (fallback to in-process map) | `src/proxy.ts` |
| Health endpoint reports persistence (postgres/redis), chain deployment, indexer, txs | `src/app/api/health/route.ts` |

### 2.3 Real 3D pipeline + CID content addressing (commit `e590a2f`)

| Change | Files |
|---|---|
| Server-side pipeline: file type/magic validation, size cap (50 MB), glTF/GLB/VRM parse via `@gltf-transform/core`, external reference rejection, optimize, stats, materials, animations, bounds; `sharp` PNG thumbnail; manifest JSON | `src/lib/assets/pipeline.ts` |
| Content-addressed storage: CIDv1 (`multiformats`), Postgres `content_blobs` + local mirror, optional Pinata pinning | `src/lib/content.ts` |
| Gateway `GET|HEAD /api/ipfs/[cid]`; sample GLB generator `/api/sample-asset`; upload route `/api/agents/[id]/assets` (owner only, rate-limited) | `src/app/api/ipfs/[cid]/route.ts`, `src/app/api/sample-asset/route.ts`, `src/app/api/agents/[id]/assets/route.ts` |
| Studio upload UI calls the real API, shows real stats/CIDs/warnings/download links, tuning sliders (roughness/metallic/bloom) and animation list applied to the 3D preview | `src/components/studio/assets-workshop.tsx` |
| Asset state per agent `/api/agents/[id]/assets-state` | `src/app/api/agents/[id]/assets-state/route.ts`, `src/lib/assets/state.ts` |

### 2.4 Metaverse adapters (commit `e590a2f`)

| Change | Files |
|---|---|
| `MetaverseAdapter` interface + Hyperfy (real HTTP API), Decentraland (Catalyst), Somnium Space OpenAPI, Voxels, generic HTTP adapters + `adapterInfo` + webhook HMAC verification | `src/lib/metaverse/adapters.ts` |
| Live adapter status probes (20 s cache) consumed by pages/APIs | `src/lib/metaverse/status.ts` |
| Live adapter reachability endpoint `/api/metaverse/adapters?platformId=[&force=1]` | `src/app/api/metaverse/adapters/route.ts` |
| Destination catalog `/api/platforms` with live probe + derived deployment counts | `src/app/api/platforms/route.ts`, `src/lib/db.ts` |
| Deployment creation calls the adapter (validateAsset + deployAgent) before recording; returns honest error otherwise | `src/app/api/metaverse/deployments/route.ts`, `src/lib/chain/tx-service.ts` |
| Destinations UI "connect" performs a real adapter probe; fabricated API base URLs/versions removed from the config modal | `src/components/metaverse/destinations-client.tsx`, `src/components/metaverse/platform-icon.tsx` |
| Deploy wizard uses the real adapter result and disables read-only destinations | `src/components/metaverse/deployments-client.tsx` |
| Tests for every adapter, catalog metadata, live status and legacy catalog reconciliation | `tests/unit/metaverse-adapters.test.ts` |

### 2.5 Admin RBAC, two-person approvals, Zod, CI, OTel (commit `e590a2f`, `4d6bf43`)

| Change | Files |
|---|---|
| Roles `owner`/`admin`/`operator`/`viewer`; role hierarchy in `requireAdmin(req, minRole)`; `/api/admin/roles` (owner-only grant/revoke, last owner protected) | `src/lib/db.ts`, `src/lib/api-utils.ts`, `src/app/api/admin/roles/route.ts` |
| Non-owner admins queue config changes for owner approval (202 + `approvals`); requester can't approve own request | `src/app/api/platform/config/route.ts` |
| Admin users table role selector uses `/api/admin/roles` | `src/components/admin/users-view.tsx` |
| Zod schemas + `parseWithSchema` applied to wallet connect, platform config, admin roles, listings, tx, asset state | `src/lib/schemas.ts`, `src/lib/api-utils.ts` |
| TanStack Query-backed `useApi` | `src/components/dashboard/data.ts`, `src/components/providers.tsx` |
| Radix Dialog-based `Modal` (focus trap, Escape, aria-modal) | `src/components/ui/modal.tsx` |
| OpenTelemetry registration via `@vercel/otel` in `instrumentation.ts` | `src/instrumentation.ts` |
| GitHub Actions CI: typecheck, lint, bun test, build; Foundry build + test | `.github/workflows/ci.yml` |
| OpenAPI updated (chain, rpc, wallet, admin roles, assets, ipfs, adapters, mint pause) | `src/app/api/openapi/route.ts` |

### 2.6 Earlier hardening (commits `06c88a3`, `568df3f`, `c40fec7`) â€” still in effect

- **`PATCH /api/platform/config` was unauthenticated** (could change fee/mint pause) â€” now `requireAdmin` (401/403).
- Admin-only endpoints: config, feature flags, announcements, moderation queue/decisions, API keys, audit log, audit/moderation CSV exports, notification read state.
- Answering Q&A requires the agent owner.
- Hydration mismatches fixed: UTC day buckets, `formatDate` in UTC, hydration-safe `TimeAgo`/`TimeUntil`/`Countdown`.
- Modal z-index fix (cookie consent/back-to-top no longer intercept modal clicks).
- `updateAgent` whitelist restricted (cannot overwrite owner/status/tokenId/royaltyBps).

### 2.7 Follow-up defect found & fixed after the first deploy (commit `d9e4553`)

- **Per-agent 3D asset CIDs were stored in a process-local `Map`** (`src/lib/assets/state.ts`), so the CID pointers were lost on every restart/redeploy even though the blobs themselves were persisted in Postgres. Fixed by storing them in `db.agentAssets` (persisted with the rest of the state to Postgres / JSON mirror) and adding a unit test.
- Verified live: uploaded a sample GLB to `ag-aura` â†’ `assets-state` returned the optimized/thumbnail/manifest CIDs â†’ restarted the Render service â†’ `GET /api/agents/ag-aura/assets-state` returned the same CIDs, and `GET /api/ipfs/<cid>` served the optimized GLB (980 bytes), the PNG thumbnail (39,691 bytes) and the manifest JSON.

### 2.8 Deployment / repo hygiene

- Removed tracked temp artifacts (`.env`, `dev.log`, `.data`, `tool-results`, `upload`, `download`) from git index.
- Root `.gitignore` added.
- `render.yaml` updated: build `bash scripts/download-anvil.sh && npm ci --include=dev && npm run build`, start `bash scripts/start-prod.sh`, Postgres/Key Value definitions, chain env vars.
- Render service env vars set: `DATABASE_URL` (internal Postgres URL), `REDIS_URL` (internal Key Value URL), `RPC_URL=http://127.0.0.1:8545`, `CHAIN_ID=31337`, `CHAIN_NAME=Sovereign Devnet`, `CHAIN_MODE=devnet`, `NEXT_PUBLIC_CHAIN_ID=31337`, `NEXT_PUBLIC_CHAIN_NAME=Sovereign Devnet`, `NEXT_PUBLIC_RPC_URL=/api/rpc`, `DEPLOYER_PRIVATE_KEY` (public Anvil key), `SOVEREIGN_ADMIN_ADDRESS=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`, plus the existing `NEXT_PUBLIC_SITE_URL`, `SESSION_SECRET`, `SOVEREIGN_DATA_DIR`, `NODE_VERSION`, `NEXT_TELEMETRY_DISABLED`.

---

## 3. Verification evidence

All checks run after the final edit.

### 3.1 Static checks and automated tests

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | exit 0, no errors |
| ESLint | `npx eslint` | exit 0, 0 errors / 0 warnings |
| App tests | `SOVEREIGN_DATA_DIR=â€¦ bun test` | **104 pass, 0 fail**, 472 assertions, 5 files (`tests/unit/security.test.ts`, `tests/unit/db.test.ts`, `tests/unit/chain.test.ts`, `tests/api/routes.test.ts`, `tests/api/chain-api.test.ts`) |
| Contract tests | `forge test` | **76 pass, 0 fail** across 6 suites (unit, fuzz, invariant 2048 calls, reentrancy, replay) |
| Production build | `npm run build` | compiled successfully |

The new tests cover: CID computation/validation/put/get, the real GLB pipeline (triangles, materials, manifest, thumbnail PNG), rejection of malformed/oversized/external-reference inputs, USDZ detection, EIP-712 helper mapping, license enum parity, webhook HMAC verification, adapter validation + honest Hyperverse error, RBAC role hierarchy and approvals, RPC proxy method allowlist (eth_accounts/eth_requestAccounts answered as `[]`, signing/admin methods 403), and the two-person approval flow.

### 3.2 Local runtime verification (Postgres 17 on 127.0.0.1:55432, Redis on 127.0.0.1:6379, Anvil on 127.0.0.1:8545)

- Boot log: `[sovereign] boot Â· db=postgres-seed Â· chain=deployed Â· bootstrap minted=15 orders=6`
- `/api/health`: `persistence.state=postgres`, postgres ok, redis ok; `chain.deployed=true`, 7 contract addresses, indexer enabled (30 events), `data.agents=15`, `txs=0` initially.
- `cast call <identity> "totalMinted()(uint256)"` â†’ `15` after bootstrap; `cast call <identity> "ownerOf(uint256)(address)"` matched the app's recorded owner after a transfer and after a purchase.
- Snapshot restore test: dumped Anvil state to Postgres (`chain_state_snapshot`, 4.7 MB hex), killed anvil, started a fresh anvil (block 0), booted the server â†’ state restored (block 458, `ownerOf(1)` = buyer, 3 confirmed txs preserved) and no re-deployment occurred.
- **Comprehensive browser E2E (13/13 passed, 0 console errors, 0 failed requests)** on the local production build backed by Postgres + Redis + Anvil:
  1. connect devnet account #0 (real signature, balance read from chain)
  2. admin console visible with role `owner`
  3. admin roles API grant viewer + revoke
  4. platform fee change 250 â†’ 275 â†’ restored
  5. list `ag-nyx` at 1.25 ETH (`approve` on-chain + EIP-712 signed order persisted)
  6. issue a license for `ag-forge` (`AgentLicenseRegistry.issueLicense`)
  7. delegate operator `0x7099â€¦79C8` (`AgentDelegationRegistry.delegate`)
  8. upload sample GLB through the pipeline, fetch `/api/ipfs/<optimizedCid>` â†’ 980 bytes `model/gltf-binary`
  9. transfer `ag-vigil` to devnet #1 (`transferFrom`)
  10. Decentraland Catalyst reachability (`authenticated: true Â· Catalyst baldr Â· healthy=true`)
  11. buyer connects devnet account #1
  12. buyer buys the listed agent via `BuyConfirmModal` (`fillOrder`) â†’ listing `sold`, owner = buyer, lastSale 1.25 ETH
  13. non-admin `/admin` gate shown

### 3.3 Live domain verification (`https://agents.aiazimara.com`)

- Deploy `4d6bf4349f` is `live`; Render logs: `[start-prod] starting anvil â€¦`, `[start-prod] anvil ready after 2 attempts`, `[sovereign] boot Â· db=postgres-seed Â· chain=deployed Â· bootstrap minted=15 orders=6`.
- `/api/health`: `persistence.state=postgres`, postgres/redis ok (1 ms), `chain.deployed=true`, chain 31337 "Sovereign Devnet", contracts deployed (identity `0x5fbdb2315678afecb367f032d93f642f64180aa3`, marketplace `0x9fe46736679d2d9a65f0992f2272de9f3c7fa6e0`, â€¦), indexer enabled (30 events), `txs: 0` at fresh boot.
- `/api/rpc`: `eth_chainId` â†’ `0x7a69` (31337); `eth_accounts` â†’ `[]`; `eth_sendTransaction` â†’ **403**.
- Live browser E2E (12/13 on one run; the single failure was leftover on-chain delegation from an interrupted earlier run, then re-verified): connect devnet #0, admin console, roles API, fee change, list with signed order, license issuance, 3D upload + gateway, transfer, purchase via `fillOrder`, buyer connect, admin gate. Delegation revoke/re-grant verified separately: `operators before: 1 â†’ after revoke: 0 â†’ after grant: 1`, 0 console errors.
- Live transactions are stored from verified receipts: e.g. `buy 0xfed87c1câ€¦` confirmed, `transfer 0x31d78c70â€¦` confirmed, `list 0x95c3bbeeâ€¦` confirmed.

---

## 4. Spec compliance & gap analysis

Status legend: **Implemented** (works end to end against the real chain), **Partial**, **Missing**.

| PRD area | Status | Evidence / gap |
|---|---|---|
| EPIC 01 Wallet connect / SIWE / sessions | **Implemented** | `/api/wallet/nonce` + `/api/wallet/connect` verify EIP-191 with viem (ERC-1271 / ERC-6492 smart-account signatures through `publicClient.verifyMessage`); nonces single-use (Redis); HttpOnly HMAC cookie; wagmi connectors: MetaMask, Coinbase Wallet, Base Account, WalletConnect (with `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`), every EIP-6963 announced wallet (Rabby, Phantom, Trust, Brave, OKX, Zerion, Rainbow…) and injected fallback; devnet test accounts on chain 31337; real chain balance. Email login is not implemented. Account export/deactivation are settings UI only. |
| EPIC 02 Identity creation studio | **Implemented** | 5-step forge; drafts persist in localStorage; mint calls `mintOwn` with `/api/agents/[id]/metadata` tokenURI; server verifies `IdentityMinted`. Runtime credential vault is still not an encrypted secret store. |
| EPIC 03 3D workshop | **Implemented (core)** | Real GLB/glTF/VRM parsing, validation (size/magic/external refs), optimization, material/texture/animation inspection, PNG thumbnail, manifest, CID storage; material/bloom/animation tuning in the studio. **Partial:** no skinned-mesh bone limit enforcement; no texture creation editor; no in-browser GLB viewer replacement (procedural 3D avatar remains the live preview). |
| EPIC 04 NFT minting | **Implemented** | Real ERC-721 mint, metadata URI, royalty, on-chain receipt verification; ERC-1155 collection contract deployed (equipment still uses the local library). |
| EPIC 05 Ownership/management | **Implemented** | On-chain transfer/approve; dashboard reads app state reconciled from receipts. |
| EPIC 06 Marketplace | **Implemented** | EIP-712 signed orders, `fillOrder` settlement, ERC-2981 royalty, fee, dedicated buy dialog, offers, price history, on-chain `AgentAuction` create/bid/settle/cancel wired and exercised in live UI acceptance, and multi-agent bundles settled via per-item signed orders. **Constraint:** bundle discounts require a future batch contract; each item currently uses its own order price. |
| EPIC 07 Licensing | **Implemented** | `AgentLicenseRegistry.issueLicense` + `LicenseIssued` verification; owner-only; revenue tracking. |
| EPIC 08 Metaverse integration | **Implemented (adapter + reachability)** | Real adapter interface + Hyperfy HTTP adapter (`/health`, `/api/world`, `POST /api/upload`) + Decentraland Catalyst reachability/validation (default `peer-testing.decentraland.org`) + Somnium Space OpenAPI + Voxels + generic HTTP adapters + webhook HMAC. Live probes cached 20 s and surfaced on `/api/platforms`, `/api/metrics` and the destinations/deployments UI. Signed entity publishing requires `DECENTRALAND_DEPLOY_API_URL` + signer authorization; without it the adapter returns an honest configuration error. Hyperverse has no public API; its catalog row was retired and the generic adapter is usable only with `HYPERVERSE_API_URL`. |
| EPIC 09 Equipment / ERC-1155 economy | **Implemented (platform ledger)** | Equipment workshop + deployed ERC-1155 contract + equipment marketplace (`/marketplace/equipment`) with vault balances, escrow, cancel refunds and purchases persisted in Postgres state. Settlement is a platform ledger, not an on-chain ERC-1155 transfer. |
| EPIC 10 Reputation / verification | **Implemented** | Reviews, moderation, provenance, verified Arena credentials and a deterministic explainable reputation score (`/api/reputation`, agent page + Passport). |
| EPIC 11 Social & discovery | **Implemented** | Follow/favorites/watchlist/compare/reviews/Q&A/activity/notifications/command palette. |
| EPIC 12 Analytics / revenue | **Partial** | Dashboard/admin analytics are derived from app state; some showcase charts remain static. |
| EPIC 13 Admin console | **Implemented** | RBAC roles, two-person approvals, audit log, moderation, feature flags, announcements, API keys, contracts, integration status; some admin pages still render seeded illustrative rows. |
| Backend architecture (NestJS, Postgres, Redis, IPFS/Arweave, indexer) | **Implemented with Next.js route handlers + services** | The app stays a monolithic Next.js server (no NestJS split). PostgreSQL and Redis are real and used; content is CID-addressed with an in-app IPFS-compatible gateway (external pinning optional via `PINATA_JWT`); the on-chain event indexer stores logs in Postgres. |
| Frontend stack | **Implemented** | Next.js 16, React 19, TypeScript, Tailwind v4, Radix Dialog, framer-motion, three/R3F/drei, zustand, wagmi v3, viem, TanStack Query, Zod. |
| Smart contracts | **Implemented, tested, deployed to devnet** | 7 contracts, 84 Foundry tests, deployed at boot on Anvil chain 31337. Public testnet/mainnet deployment pending a funded key (faucets require interactive captcha). |
| Security architecture (Â§10) | **Implemented** | CSRF origin check, Redis rate limits, CSP/HSTS, body caps, prototype-pollution rejection, RFC 7807, request IDs, audit log, signed sessions with real signatures, RPC method allowlist. Admin is single-workspace RBAC; no external multisig. |
| Testing (A§12) | **Implemented** | 234 bun tests + 84 forge tests + live browser E2E acceptance (fixed price, auctions, Decentraland adapter). CI workflow added (GitHub Actions). |
| Deployment (A§13) | **Implemented (devnet)** | Render web service + Postgres + Key Value + custom domain live; devnet chain launched in start script; isolated `render.staging.yaml` + `docs/STAGING.md` + staging smoke script provided (hosted staging apply is an operator step). |
| Observability (A§9) | **Implemented** | `/api/health`, `/api/metrics`, request IDs, indexer status, admin operations dashboard, `@vercel/otel` registration and a built-in OTLP/HTTP JSON collector (`/api/otlp/v1/traces`, `/api/otlp/status`). No external durable tracing backend/error tracker is configured. |

---

## 5. Operations notes

- Render boot sequence: build downloads anvil + builds Next; start launches Anvil on `127.0.0.1:8545`, then Next on `$PORT`. On first boot no state exists â†’ contracts are deployed, 15 seeded identities minted, 6 signed orders created (`bootstrap`). State is then persisted to Postgres, including an Anvil snapshot (`chain_state_snapshot`) refreshed after every verified transaction and every ~45 s when a new block exists.
- If Render restarts and the snapshot restore succeeds, the same contracts/owners are kept. If the snapshot is missing, the app redeploys the suite and re-bootstraps seeded identities (agent token ids updated to the new deployment).
- To run against Sepolia or another EVM chain instead of the devnet, set `CHAIN_MODE=external`, `RPC_URL=<rpc>`, `CHAIN_ID=<id>`, `CHAIN_NAME=<name>`, `DEPLOYER_PRIVATE_KEY=<funded key>`, `NEXT_PUBLIC_CHAIN_ID`, `NEXT_PUBLIC_CHAIN_NAME`, `NEXT_PUBLIC_RPC_URL=<rpc or /api/rpc>`.
- Local dev without Postgres/Redis: leave `DATABASE_URL`/`REDIS_URL` unset â†’ JSON file store + in-memory nonces/rate limiting; chain can be omitted until needed (chain actions fail with an explicit error when not configured).

---

## 6. Commands

```bash
# App
cd sovereign-agents
npx tsc --noEmit
npx eslint
bun test                       # 103 tests
npm run build

# Contracts
cd sovereign-agents/contracts
forge test                     # 76 tests

# Deploy contracts manually to any RPC
cd sovereign-agents
RPC_URL=http://127.0.0.1:8545 bun scripts/deploy-chain.ts

# Local full stack (example)
DATABASE_URL=postgresql://postgres@127.0.0.1:55432/sovereign_agents \
REDIS_URL=redis://127.0.0.1:6379 \
RPC_URL=http://127.0.0.1:8545 \
DEPLOYER_PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 \
SOVEREIGN_ADMIN_ADDRESS=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 \
npm run build && npm run start
```

---

## 7. Multichain, Genesis Protocol, Agent Arena, Runtime Vault & Equipment (this pass)

### 7.1 Multichain foundation
- `src/lib/networks.ts`: registry of the 8 Alchemy networks (Ethereum, Sepolia, Base, Base Sepolia, Arbitrum One, Arbitrum Sepolia, Polygon, Polygon Amoy), Base Vibenet (84538453, public RPC `https://rpc.vibes.base.org`, WS `wss://rpc.vibes.base.org/ws`, explorer `chain.base.org/vibenet/explorer`, faucet `chain.base.org/vibenet/faucet`), two Starknet Cairo VM networks (SN_MAIN, SN_SEPOLIA) and the local Sovereign Devnet (31337), with official logos in `public/logos/`.
- Server-side per-network contract deployment: `src/lib/chain/multichain.ts` (`ensureMultichainDeployments`) deploys the full contract suite per network with per-network deployer keys (`DEPLOYER_PRIVATE_KEY_<KEY>`); deployment records live in `db.chainDeployments`.
- Live APIs: `GET /api/networks` (RPC status, gas price, latency, deployment, CoinGecko price per network), `GET /api/prices` (CoinGecko primary, Alchemy Prices fallback), `POST/GET /api/rpc/[network]` (allowlisted JSON-RPC proxy per network), `GET /api/wallet/nfts` (Alchemy NFT API), `GET /api/wallet/balance?network=`, `/api/wallet/chain` (per-network).
- Wallet/UI: wagmi registers all 10 EVM chains (including Base Vibenet), `switchToChain` falls back to `wallet_addEthereumChain`; `NetworkSwitcher`, `/networks` directory page, `NetworkLogo` in footer/filters/settings/scan/chain badges; USD conversions use the live CoinGecko price store (hard-coded 3480 rate removed). The registry supports `publicRpc` networks (`networkRpcSource` → `"public"`), and `GET /api/networks` exposes `publicRpc`, `wsUrl` and `faucetUrl` per network.

### 7.2 Genesis Protocol (tiers, rarity, reveal, passport)
- `src/lib/genesis.ts` + `src/lib/genesis-protocol.ts`: five genesis tiers (INITIATE, ASCENDANT, ELITE, SOVEREIGN, TRANSCENDENT), rarity mapping, deterministic identity glyph, authoritative genesis records, supply accounting, EIP-712 mint vouchers, and the persisted mint lifecycle.
- `contracts/src/AgentIdentityNFTV2.sol`: voucher-enforced identity contract (`mintWithVoucher`) with tier/edition/supply caps; deployed as the `identity` contract by `deploySuite`.
- Routes: `/genesis`, `/genesis/rarity`, `/genesis/collections`, `/genesis/history`, `/genesis/reveal/[agentId]` (tier-driven reveal with VFX registry, reduced-motion support, replay after refresh without re-minting), and `/genesis/create`.
- APIs: `GET /api/genesis`, `GET /api/genesis/agents/[agentId]`, `POST /api/genesis/agents/[agentId]/presentation`, `GET|POST|PATCH /api/genesis/collections`, `GET|POST /api/genesis/templates`, `POST /api/agents/[id]/prepare-mint`.
- Agent Passport: `/agents/[agentId]/passport` aggregates identity, genesis, capabilities, Arena record, evolution, metaverse and ownership from live records.
- Marketplace: genesis tier badges on agent cards, genesis tier filter chips, and tier badges/filters in the marketplace browser.

### 7.3 Agent Arena (deterministic simulation + independent evaluator + verified runtime execution)
- `src/lib/arena-core.ts`: six worlds (Combat, Intelligence Lab, Strategy & Economy, Exploration & Survival, Cooperative Missions, Adversarial & Robustness Lab), deterministic seeded simulation engines, independent evaluator scoring, per-world Elo, league tiers, capability ranks and 8 executable challenge specifications.
- `src/lib/arena.ts`: match persistence, per-world rating ladders (verified `byWorld` vs. exhibition `exhibitionByWorld`), performance credentials, knockout tournaments (2â€“8 agents) and the overview aggregator.
- `src/lib/arena/{runtime.ts,runtime-registry.ts,sandbox.ts,strategy-env.ts,verified.ts,capability-registry.ts}`: runtime adapters (OpenAI-compatible + HTTP agent), capability/tool authorization, execution grants, isolated JavaScript sandbox, strategy duel environment, evaluator signing (Ed25519) and verified runtime Arena execution with content-addressed evidence.
- APIs: `GET /api/arena`, `GET|POST /api/arena/matches`, `GET /api/arena/matches/[id]`, `GET /api/arena/leaderboard`, `GET /api/arena/challenges`, `GET|POST /api/arena/tournaments`, `GET /api/arena/credentials`, `GET /api/arena/agents/[id]`, `POST /api/arena/verified`, `GET|POST|DELETE /api/agents/[id]/grants`, `GET|POST|DELETE /api/agents/[id]/runtime-connection`.
- UI: `/arena` hub, `/arena/worlds`, `/arena/worlds/[worldId]`, `/arena/challenges`, `/arena/challenges/[challengeId]`, `/arena/duels`, `/arena/duels/[matchId]` (step-by-step replay), `/arena/tournaments`, `/arena/tournaments/[tournamentId]`, `/arena/leaderboards`, `/arena/agents/[agentId]`, `/arena/training`, `/arena/developer`, `/arena/credentials`.

### 7.4 Encrypted runtime credential vault, per-wallet profiles, equipment
- `src/lib/runtime-vault.ts` + `GET|POST /api/agents/[id]/runtime`: AES-256-GCM encrypted runtime credentials (`RUNTIME_VAULT_KEY`), never returned in plaintext; real HTTP probe (`probeRuntimeEndpoint`) with SSRF guard (private/loopback refused, 5s timeout).
- `GET|PUT /api/profile`: per-wallet profile persisted server-side (display name, bio, email), used by the dashboard header and settings; `GET /api/profile?all=1` admin listing.
- `GET|POST /api/equipment`: ERC-1155 equipment catalogue + per-agent loadout persisted server-side (slot/class compatibility enforced; owner only).

### 7.5 On-chain auction settlement
- `tx-service` kinds `auction-create`, `auction-bid`, `auction-settle`, `auction-cancel` verify `AuctionCreated` / `BidPlaced` / `AuctionSettled` / `AuctionCancelled` events from `AgentAuction`.
- `trade-panel.tsx` wires bid/settle/cancel to `AgentAuction` for listings with an `auctionId`; `agent-actions.tsx` opens auctions via `createAuction` after approving the auction contract.

### 7.6 Verification (this pass)
- `npx tsc --noEmit` â†’ 0
- `npx eslint` â†’ 0 errors (22 warnings)
- `bun test tests` â†’ 194 pass, 0 fail across 16 files (includes Arena engine, verified runtime execution, Genesis protocol, migration, ownership adapter, VFX registry, UI states, world glyphs)
- `forge test` â†’ 84 pass, 0 fail across 7 suites (includes AgentIdentityNFTV2 voucher tests)
- `next build` â†’ exit 0
- Live domain (`https://agents.aiazimara.com`) after deploy of commit `69a1c66`: `/api/health` ok (postgres+redis ok, chain 31337 deployed, indexer enabled), `/api/networks` returns 9 networks with live RPC + CoinGecko prices, `/api/arena` returns 6 worlds + verified challenge catalogue + evaluator identity, `/api/genesis` resolves 15 agents across five tiers; all 27 checked routes return HTTP 200; live browser E2E: 13/14 passed (the remaining script check was a selector issue in the test script itself, verified separately: replay viewer steps through events, 0 console errors).
