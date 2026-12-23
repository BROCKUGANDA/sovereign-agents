# Sovereign Agents — Fullstack Audit & Spec Gap Report

**Product:** Sovereign Agents (AI Azimara) · **Domain:** https://agents.aiazimara.com
**Source:** https://github.com/BROCKUGANDA/sovereign-agents
**Render service:** `srv-dcli8j6c6qcc73dcvcig` (`sovereign-agents`, Frankfurt, starter, health check `/api/health`)
**Audit date:** 2026-12-23

---

## 1. Executive summary

The application is a complete, working Next.js 16 web application covering the product surface described in the master PRD (discovery, identity forge, 3D studio, marketplace, licensing, metaverse deployment, dashboard, admin console, docs, blockchain scan) with a real server-side domain layer, session authentication, input validation and rate limiting. This audit hardened authorization, fixed two real security/UX defects, added a tested Solidity contract suite, and deployed the app on Render with the `agents.aiazimara.com` domain.

**What is real vs. simulated**

| Area | State |
|---|---|
| UI, routing, discovery, forge wizard, studio, marketplace, licensing, deployments, dashboard, admin, docs, scan | **Implemented and working** (44 pages, 35 API route handlers, 31,795 lines TS/TSX) |
| Wallet auth for browser wallets | **Real** EIP-191 signature verification over a one-time SIWE-style nonce (`viem`), HMAC-signed HttpOnly session cookie |
| Demo/WalletConnect/Email wallet providers | **Simulated**, clearly labelled in the connect modal and docs |
| Chain settlement (mint, transfer, buy, royalties) | **Simulated chain layer** (`/api/tx` dispatcher, deterministic block/gas/hash) — no transactions are broadcast; no funds move |
| Smart contracts | **Implemented and tested locally** (Foundry, 72 tests) — **not deployed** to a public network |
| Data store | JSON file via `src/lib/db.ts` (`SOVEREIGN_DATA_DIR`, default `./.data`); on Render's ephemeral disk data resets on redeploy |

---

## 2. What was changed during this audit

### 2.1 Security / authorization hardening (commit `06c88a3`)

Found and fixed: **`PATCH /api/platform/config` accepted unauthenticated requests** and changed the marketplace fee / minting pause state.

| Change | Files |
|---|---|
| Added `requireAdmin(req)` — 401 without a signed wallet session, 403 if the session wallet is not the platform administrator | `src/lib/api-utils.ts` |
| Admin identity: `SOVEREIGN_ADMIN_ADDRESS` env override, else `db.adminAddress` (seeded to the demo wallet, claimable once by the first connecting wallet, persisted) | `src/lib/db.ts` |
| Admin-only endpoints: `PATCH /api/platform/config`, `PATCH /api/feature-flags`, `POST/PATCH /api/announcements`, `GET/PATCH /api/moderation`, `GET/POST/DELETE /api/apikeys`, `GET /api/audit`, `GET /api/export?type=audit|moderation` | route handlers |
| `GET /api/platform/config` now returns `isAdmin` for the current session; the admin console shows an "Administrator wallet required" gate for other wallets | `src/components/admin/shell.tsx` |
| `POST /api/notifications`, `POST /api/notifications/read` require a wallet session | route handlers |
| `PATCH /api/questions` (answering Q&A) requires the agent owner; the answer button is shown only to the owner and uses the real composer (removed the demo answer) | `src/app/api/questions/route.ts`, `src/components/discovery/qa-panel.tsx` |
| CSV exports: `audit`/`moderation` admin-only, `earnings` requires a wallet session | `src/app/api/export/route.ts` |
| API keys panel shows a restricted notice for non-admin wallets | `src/components/dashboard/api-keys.tsx` |
| `updateAgent` whitelist tightened — server-owned fields (`owner`, `status`, `tokenId`, `royaltyBps`, `contract`, `chainId`, etc.) cannot be written via PATCH | `src/lib/db.ts` |

### 2.2 Bug fixes verified in a browser

| Defect | Fix | Commit |
|---|---|---|
| **Hydration mismatch (React #418)** on `/dashboard` and `/dashboard/earnings` when the browser timezone differs from the server (local-midnight day buckets) | Bucket revenue by UTC day (`Date.UTC`); `formatDate` and the AreaChart tooltip format dates in UTC | `568df3f` |
| **Cookie-consent banner (`z-[110]`) and BackToTop (`z-[100]`) overlapped modals (`z-[90]`)** and intercepted clicks on modal buttons (e.g. "Issue license" was unclickable) | Consent `z-82`, back-to-top `z-84`, offline banner `z-86`, modal `z-100` (toasts `120`, palette `130` stay on top) | `568df3f` |
| Transaction failure showed "Transaction reverted" instead of the real error | `TransactionFlow` reads RFC 7807 `detail`/`title` | `568df3f` |
| Remaining **hydration mismatches** from `timeAgo()`/`timeUntil()`/countdowns evaluated during render (offers `expires in`, deployments, licenses, versions, notification bell, watchlist) | New `TimeUntil` component; `TimeAgo` and `useCountdownMs` start from a neutral placeholder and read the clock after mount; all render-time calls replaced | `c40fec7` |
| `react-hooks/purity` lint errors (`Date.now()` during render in admin audit/marketplace) | Clock captured after mount; range cutoff from user action | `06c88a3` |
| ESLint scanned vendored OpenZeppelin/forge-std JS | `contracts/**` added to `globalIgnores` | `06c88a3` |
| `bun test` picked up OpenZeppelin JS tests | `bunfig.toml` test root `./tests`, `"test": "bun test tests"` | `06c88a3` |

### 2.3 Smart contract suite (new, `sovereign-agents/contracts/`)

Foundry project, Solc 0.8.24, OpenZeppelin Contracts 5.1.0.

| Contract | Standard | Highlights |
|---|---|---|
| `AgentIdentityNFT.sol` | ERC-721 + ERC-2981 + AccessControl | `MINTER_ROLE` minting, immutable royalty cap, max supply, emergency `setMintingPaused`, per-token/default royalties |
| `AgentAssetCollection.sol` | ERC-1155 + ERC-1155Supply + ERC-2981 | Edition creation with supply caps, URI, compatibility label, batch transfers |
| `AgentMarketplace.sol` | EIP-712 + ReentrancyGuard | Signed sell orders (`seller, tokenId, paymentToken, price, nonce, deadline`), replay protection, expiry, chain-id-bound domain, atomic settlement honoring ERC-2981 and a capped platform fee |
| `AgentAuction.sol` | ReentrancyGuard | English auctions with escrowed bids, 5% increment, outbid refunds, royalty/fee settlement |
| `AgentLicenseRegistry.sol` | AccessControl | Issue/revoke/expire licenses independent of ownership; exclusive conflict checks |
| `AgentDelegationRegistry.sol` | AccessControl | Scoped operator authority (`RUN`, `SPEAK`, `TRANSACT`, `DEPLOY`) with expiry + daily budget; ownership transfer never grants delegation |
| `PlatformFeeManager.sol` | AccessControl | 48h timelocked fee/treasury changes with hard fee cap |
| `script/Deploy.s.sol` | Foundry Script | Deploys all seven contracts; env-configured roles |

**Tests:** `contracts/test/*.t.sol` — 72 tests, all passing: unit tests for every access-control, royalty, supply, replay, expiry, signature-tampering and fee-cap case; fuzz tests for royalty/fee/price conservation; a stateful invariant test (2,048 handler calls, 0 reverts) asserting the marketplace never retains ETH and ownership never bricks; a reentrancy test proving a signed order cannot be double-filled.

### 2.4 Deployment

- GitHub repository created: `https://github.com/BROCKUGANDA/sovereign-agents` (public, `main`).
- Render web service created: `srv-dcli8j6c6qcc73dcvcig`, root directory `sovereign-agents`, build `npm ci --include=dev && npm run build`, start `npm run start`, health check `/api/health`, plan `starter`, region `frankfurt`, `NODE_VERSION=22.14.0`, `NEXT_PUBLIC_SITE_URL=https://agents.aiazimara.com`, `SESSION_SECRET` generated, `SOVEREIGN_DATA_DIR=/tmp/sovereign-agents-data`.
- Render custom domain `agents.aiazimara.com` added (`cdm-dcli8sjtqb8s73dllmo0`, verified).
- Cloudflare DNS CNAME `agents → sovereign-agents-12md.onrender.com`, DNS-only (record `8ac4ddacb8c6f006f4e7199076245680`), matching the tessera/patchline/vantrel convention to avoid Cloudflare Error 1000.
- Render Blueprint files added: `render.yaml` and `sovereign-agents/render.yaml`.

---

## 3. Verification evidence

All commands run after the final edit.

### 3.1 Static checks and automated tests

| Check | Command | Result |
|---|---|---|
| TypeScript | `npx tsc --noEmit` | exit 0, no errors |
| ESLint | `npx eslint` | exit 0, 0 errors / 0 warnings |
| App tests | `SOVEREIGN_DATA_DIR=… bun test` | **76 pass, 0 fail**, 344 assertions, 3 files (`tests/unit/security.test.ts`, `tests/unit/db.test.ts`, `tests/api/routes.test.ts`) |
| Contract tests | `forge test` | **72 pass, 0 fail** across 6 suites (unit, fuzz, invariant, reentrancy) |
| Production build | `npm run build` | compiled successfully, 44 routes generated |
| Deploy simulation | `forge script script/Deploy.s.sol` | ran successfully, all 7 contracts deployed locally |

The bun suite covers: address/hash/id/rating validators, text sanitization (HTML strip, control chars, zero-width), attack-pattern detection, origin/CSRF checks, session token create/verify/expiry/tamper, SIWE message construction, nonce single-use, DB mutations (listing/purchase/offer/license/transfer/updateAgent whitelist/tx lifecycle), admin identity claim + env override, and API handlers invoked directly with `Request` objects: agents CRUD + mass-assignment, wallet connect/nonce/disconnect, tx dispatcher, marketplace listings/offers, licenses, deployments, moderation, announcements, feature flags, API keys, reviews, questions ownership, permissions/memory ownership, and admin RBAC (401 unauth / 403 non-admin / 200 admin).

### 3.2 Live domain verification (`https://agents.aiazimara.com`, after final deploy)

| Check | Result |
|---|---|
| HTTPS + certificate | `200`, `ssl_verify_result=0` |
| Security headers | CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, COOP, CORP, `X-Frame-Options` present |
| Pages | 43 routes checked (all 44 page routes incl. dynamic detail pages) — all `200`, unknown route `404` |
| APIs | 26 GET endpoints — all `200` |
| `robots.txt` / `sitemap.xml` / `manifest.webmanifest` / `security.txt` | `200`, all reference `agents.aiazimara.com` |
| `og:url` | `https://agents.aiazimara.com` |
| Unauthenticated `PATCH /api/platform/config` | **401** |
| Unauthenticated `GET /api/audit`, `GET /api/export?type=audit` | **401** |
| Cross-origin `POST /api/wallet/connect` (`Origin: https://evil.example`) | **403** |
| Path traversal `/../../etc/passwd` | **403** |
| XSS-ish query `<script>` | **403** |
| Browser sweep (desktop 1440×900 + mobile 390×844, 13 routes each) | all `200`, **0 console errors**, no horizontal overflow |
| Timezone hydration check (`America/Los_Angeles`, `Pacific/Kiritimati`) | **0 errors** on `/dashboard`, `/dashboard/earnings`, `/marketplace`, `/marketplace/ls-1`, `/marketplace/ls-2`, `/agents/ag-atlas`, `/agents/ag-nova`, `/metaverse`, `/metaverse/deployments`, `/studio/ag-atlas`, `/dashboard/watchlist` |
| Authenticated functional E2E (Kiritimati TZ) | **9/9 steps passed, 0 console errors**: demo wallet connect → 45-route sweep → issue license (persisted `lc-…`, type=commercial) → buy `ls-4` via tx modal (listing `sold`, owner = wallet, sale 5.9 ETH) → toggle feature flag (persisted) → forge identity step → draft survives reload → mark notifications read (`unread=0`) → non-admin wallet denied on `/admin` with 403 on admin APIs while public pages remain 200 |

Local HTTP verification against the production build also confirmed:
- Unauthenticated mutations return 401 (config, flags, announcements, moderation, apikeys, audit, export, notifications)
- Non-admin wallet session gets 403 on all admin endpoints; admin wallet gets `isAdmin:true` and succeeds
- CSRF mismatch → 403; attack patterns → 403; unknown route → 404

### 3.3 Known operating notes

- Render restarts/redeploys reset the JSON store (`SOVEREIGN_DATA_DIR=/tmp/sovereign-agents-data`), so demo state (including the admin wallet claim) resets; the first wallet that connects after a reset claims admin and the demo portfolio.
- `SESSION_SECRET` is generated per service; sessions survive inside an instance only.
- In my automated test run the first connected wallet was a random demo address and became admin — this is the designed "first wallet claims" behavior.

---

## 4. Spec compliance & gap analysis

Status legend: **Implemented** (works end to end in this app), **Simulated** (works in the demo chain layer, clearly labelled), **Partial**, **Missing**.

| PRD area | Status | Evidence / gap |
|---|---|---|
| EPIC 01 Wallet connect / SIWE / sessions / multi-wallet / preferences | **Implemented (browser wallets) / Simulated (demo, WalletConnect, Email)** | `/api/wallet/nonce` + `/api/wallet/connect` verify EIP-191 with viem; HttpOnly HMAC cookie; disconnect, chain switch, balance, tx history; account export/deactivation are UI-level settings only (`settings-view.tsx`) |
| EPIC 02 Identity creation studio (wizard, validation, drafts survive refresh) | **Implemented** | 5-step forge under `/create/*`, draft persisted in localStorage (`sovereign-draft`), review + mint through `/api/tx` |
| EPIC 02 Runtime config, credential vault | **Partial** | Provider/model/status/endpoint config exists and is validated; **no encrypted secret vault, no live runtime health check** to external model services |
| EPIC 03 3D workshop | **Partial** | Procedural 3D avatar (R3F) for all 10 form types, interactive orbit/zoom, equipment slots and a staged upload pipeline. **Gaps:** no real GLB/GLTF/VRM/USDZ loader/validator/optimizer/thumbnailer — the file picker runs a simulated pipeline (`assets-workshop.tsx startPipeline`); no texture/material editor, no animation playback, no mobile-specific LOD beyond responsive canvas |
| EPIC 04 NFT minting | **Simulated** | Full mint UX (preview, gas estimate, pending/confirming/confirmed, receipt, scan link) via `/api/tx`; **no on-chain broadcast** — ERC-721 implementation exists in `contracts/src/AgentIdentityNFT.sol` but the app is not wired to a deployed contract. ERC-1155 likewise |
| EPIC 05 Ownership/management dashboard | **Implemented (simulated chain)** | 10 dashboard routes; ownership changes go through the dispatcher; not read from chain events |
| EPIC 06 Marketplace | **Implemented (simulated chain)** | Discovery, filters, fixed price, auctions, offers, accept/decline, price history, trade history; **no EIP-712 signed orders in the web app** (the contract supports them); no bundle listing; no real chain settlement |
| EPIC 07 Licensing | **Implemented (simulated)** | Issue/receive licenses, types, scope, expiry, revenue; app logic mirrors `AgentLicenseRegistry.sol` |
| EPIC 08 Metaverse integration | **Partial / Simulated** | Platform registry, deploy/pause/retire/sync lifecycle, per-platform status and formats, deployment console; **no real external platform adapter** (no Hyperverse/Somnium/Spatial API calls) — the `MetaverseAdapter` interface is documented in `/docs` and the deploy route models adapter behavior |
| EPIC 09 Equipment / ERC-1155 economy | **Partial** | Equipment library with slots/compatibility in the studio; `AgentAssetCollection.sol` implemented; **no equipment marketplace** |
| EPIC 10 Reputation / verification | **Partial** | Creator verification flags, provenance, scan page, reviews, moderation report flow; no algorithmic reputation service |
| EPIC 11 Social & discovery | **Implemented** | Follow, favorite, watchlist, compare, reviews, Q&A, activity feed, notifications, command palette |
| EPIC 12 Analytics / revenue | **Partial** | Dashboard/admin analytics from db aggregates; no cohort/API usage analytics; portfolio valuation is clearly labelled estimated |
| EPIC 13 Admin console | **Implemented** (RBAC now enforced) | Users, moderation, marketplace, contracts, integrations, audit, operations; audit log is append-only in the JSON store |
| Backend architecture (NestJS, Postgres, Redis, IPFS/Arweave, indexer) | **Not implemented as specified** | This build uses Next.js route handlers, a JSON file store, no Redis queues, no IPFS/Arweave pinning, no chain indexer. Functional for the product surface; not the distributed architecture in §3/§6 |
| Frontend stack | **Implemented (subset)** | Next.js 16, React 19, TypeScript, Tailwind v4, Radix-free custom UI kit, framer-motion, three/R3F/drei, zustand, viem. **Not used:** wagmi, TanStack Query, Zod, Radix UI |
| Smart contracts | **Implemented & tested (contracts) / not deployed** | 7 contracts + deploy script + 72 Foundry tests. **No mainnet/testnet deployment, no verification, no external audit** |
| Security architecture (§10) | **Implemented in app surface** | CSRF origin check, rate limits, CSP/HSTS, body caps, prototype-pollution rejection, RFC 7807 errors, request IDs, audit log, signed sessions. **Not present:** dependency scanning CI, external secret manager, real multisig admin |
| Testing (§12) | **Implemented** | 76 bun tests + 72 forge tests + browser E2E verified manually; no CI workflow file and no visual-regression suite |
| Deployment (§13) | **Partial** | Render web service + Cloudflare DNS live; no staging/testnet environments, no CI/CD pipeline beyond Render auto-deploy |
| Observability (§9) | **Partial** | `/api/health`, `/api/metrics`, request IDs, admin operations dashboard; no OpenTelemetry/error-tracking integration |
