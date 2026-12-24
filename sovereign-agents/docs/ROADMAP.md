# Sovereign Agents — Acceptance Record & Roadmap

Updated: 2026-12-24

This file tracks what has actually been verified end-to-end, what was added in
the latest build, and the honest operational constraints that remain.

## Verified in live UI acceptance

**Run:** 2026-12-24 — fresh Anvil devnet (chain 31337) + production Next build
(`npm run build`) + real headless Chromium (Playwright) driving the live UI.
Script: `scripts/e2e-wallet-flow.mjs`. Result: **exit 0**, `consoleErrors: []`,
`pageErrors: []`.

| Step | Evidence from the run |
|---|---|
| Connect wallet | Devnet #0 (`0xf39F…2266`) connected through the Connect modal + SIWE signature; session cookie confirmed by `/api/profile`. |
| Create in Forge | Agent created through `/create/identity` → `/create/review`; Genesis provenance checklist 7/7; Creator Genesis selected (`ag-vw8euorye3`). |
| Mint | `prepare-mint` → `AgentIdentityNFTV2.mintWithVoucher`; minted token **#15** on identity `0x5fbdb2315678afecb367f032d93f642f64180aa3`; server verified the receipt/metadata and persisted `minted`. |
| Transfer | Agent detail → Transfer modal → on-chain `transferFrom` to devnet #1 (`0x7099…79C8`); server ownership reconciled to recipient. |
| Listing | Switched to devnet #1; List for sale fixed price **1.25 ETH**; approval tx → signed EIP-712 order → active listing `ls-lad7d0sahm` with order present. |
| Purchase | Switched to devnet #0; `Buy now` → `BuyConfirmModal` → `AgentMarketplace.fillOrder`; server verified receipt; agent owner reconciled to `0xf39F…2266`; listing sold. |
| 3D asset | Studio → Assets → **Process sample GLB**; real GLB pipeline returned optimized CID `bafkreidas3anqgstq7x66x57fb4hu2a6blfva4idcebxleqmguo4figlzu` and persisted it via assets-state. |
| Deploy | Metaverse → Deploy agent → **Decentraland** → Catalyst reachability/checks passed against the real `https://peer-testing.decentraland.org` testing content server → publishing gateway returned `dcl-e2e-my0osmci` → deployment `dp-oapuf7smcq`, status `live`, destination `https://play.decentraland.org/?position=0,0&deployment=dcl-e2e-my0osmci`. |
| Auction: create | Owner #0 opened a **24h on-chain auction** via List for sale → auction; reserve **0.5 ETH**; `AgentAuction.createAuction` verified; listing `ls-heec30sp7q`, auction **#1**. |
| Auction: bid | Switched to devnet #1; marketplace trade panel `Place bid` **0.6 ETH** → `AgentAuction.placeBid`; `BidPlaced` verified; server recorded the offer and top bid 0.6 ETH. |
| Auction: settle | Advanced Anvil time past the auction window; seller #0 used the UI **Settle auction on-chain** → `AgentAuction.settleAuction`; `AuctionSettled` verified; listing became `sold`, ownership reconciled to winner #1 (`0x7099…79C8`). |
| Auction: cancel | Winner #1 opened auction **#2** (listing `ls-mvgzutt1xo`, reserve 0.75 ETH) and cancelled it through the agent UI **Cancel listing** → `AgentAuction.cancelAuction`; `AuctionCancelled` verified; listing status `cancelled`. |
| Console health | `consoleErrors: []`, `pageErrors: []`. |

**Honest scope of the acceptance run:**
- Chain operations ran on the local Anvil devnet, not a public testnet/mainnet.
- Decentraland **Catalyst reachability/auth** was a real HTTP call to
  `https://peer-testing.decentraland.org`; the signed-entity **publishing step**
  went through a local gateway stub configured with
  `DECENTRALAND_DEPLOY_API_URL` because no Decentraland publishing signer with
  LAND/NAME or third-party authorization is configured. The UI → API → adapter →
  HTTP → DB path is real, but this was not a scene publication to the live
  Decentraland network.
- Hyperverse was removed from acceptance/configuration because there is no
  public Hyperverse deployment API URL; its adapter remains inert unless an
  operator explicitly supplies `HYPERVERSE_API_URL`.

**Re-run locally:**

```bash
npm install --no-save --package-lock=false playwright-core
ANVIL_BIN=<path-to-anvil> CHROMIUM_PATH=<path-to-chromium> node scripts/e2e-wallet-flow.mjs
```

## Metaverse target decision (resolved)

**First metaverse deployment target: Decentraland** (also in
`PROJECT_CONFIG_ADR.md`).

- Decentraland is open, EVM-native and GLB/glTF-first; the adapter performs real
  Catalyst `/about` + `/status` reachability checks and validates GLB/glTF assets.
- Default endpoints: `DECENTRALAND_CONTENT_URL=https://peer-testing.decentraland.org/content`
  and `DECENTRALAND_CATALYST_URL=https://peer-testing.decentraland.org`.
- Publishing a signed scene entity requires `DECENTRALAND_DEPLOY_API_URL` plus a
  signer identity with LAND/NAME or third-party authorization.
- Hyperverse has no public API URL and is no longer a default or acceptance
  target; its catalog row was retired and the generic HTTP adapter is available
  only when `HYPERVERSE_API_URL` is set. Other destinations stay behind the
  provider-agnostic adapter interface.

## Metaverse adapter refresh (2026-12-24)

- **Hyperfy** (`github.com/hyperfy-xyz/hyperfy`) is now a first-class destination: real `GET /health` + `GET /api/world` reachability (default `https://play.hyperfy.xyz`, read-only), and real asset publishing via `POST /api/upload` (multipart `file`, stored as `<sha256>.<ext>`, served at `/assets/<sha256>.<ext>`) when `HYPERFY_API_URL` points at an operator's own world.
- **Somnium Space**: real OpenAPI client at `https://somniumspace.org/v3/openAPI/api` (`OPEN-API-KEY` = `SOMNIUM_API_KEY`); the public API is read-only (no publish endpoint) so deployments are refused honestly.
- **Voxels**: real public read probe (`https://www.voxels.com/api/parcels.json?limit=1`) and `POST /api/collections` when `VOXELS_API_TOKEN` is set.
- **Decentraland**: unchanged Catalyst `/about` + `/status` reachability and `DECENTRALAND_DEPLOY_API_URL` publishing gateway.
- **Hyperverse**: adapter entry retired from the catalog (no public API); generic HTTP adapter only with `HYPERVERSE_API_URL`.
- **Live status**: `src/lib/metaverse/status.ts` probes all destinations over HTTP (20 s cache). `/api/metaverse/adapters?platformId=`, `/api/platforms`, `/api/metrics`, `/`, `/metaverse`, `/metaverse/destinations`, `/metaverse/deployments` and the admin console show measured reachability/latency; deployment counts come from actual deployment records; the fabricated `adapter.<name>.sovereign.xyz` API bases and static adapter versions were removed.

## Implemented in this build

| Item | Implementation | Verification |
|---|---|---|
| **Auction UI wiring** | On-chain create (with approval wait), bid, settle and cancel through `agent-actions.tsx` + `trade-panel.tsx`; `AgentAuction` event verification in `tx-service`; canceled/ended countdown controls. Fixed a settlement race where verified `AuctionSettled` events could be rejected on server wall-clock skew. | Interactive UI acceptance above (create → bid → settle → cancel) with zero page/console errors. |
| **Agent bundles** | `AgentBundle` model persisted in Postgres state; `GET|POST /api/marketplace/bundles`, `GET|POST /api/marketplace/bundles/[id]`; bundle purchase verifies every `fillOrder` receipt (buyer, seller, token, price, marketplace target) before transferring ownership records; UI at `/marketplace/bundles` with approve + sign creation and multi-order purchase. An agent in an active bundle cannot be listed individually. | Unit + API tests; the live UI acceptance did not exercise bundle UI end to end (API/settlement logic is covered by tests). |
| **Equipment marketplace** | Platform vault ledger (`equipmentBalances`) + `equipmentListings`; creating equipment editions credits creator supply; `GET|POST /api/marketplace/equipment`, `GET|POST /api/marketplace/equipment/[id]`; listing escrows units, cancel refunds, buy credits buyer; UI at `/marketplace/equipment`. | Unit + API tests (mint → list → buy/cancel balance reconciliation). Settlement is a server-authoritative vault ledger, not an on-chain ERC-1155 transfer. |
| **Algorithmic reputation** | Deterministic explainable score (0–1000, grades) from verified Arena (40%), Genesis provenance (20%), market history (15%), live deployments (15%), community reviews (10%); `GET /api/reputation` + `GET /api/reputation/[agentId]`; `ReputationCard` on agent page and Agent Passport. | Unit + API tests; no verified-match signal gives 0 Arena points and the disclaimer states it is not a universal credit rating. |
| **Staging environment** | `render.staging.yaml` (isolated staging service + staging Postgres/Key Value, `STAGING=true`, `autoDeploy: false`), `docs/STAGING.md`, `scripts/staging-smoke.mjs` covering health, chain V2, Decentraland reachability, bundles, equipment, reputation, OTLP and key routes. | Smoke script committed; docs describe local staging profile. Hosted staging service is an operator apply step (not provisioned by this run; production is deployed on Render). |
| **OTLP collector** | Built-in OTLP/HTTP JSON receiver at `POST /api/otlp/v1/traces`, status at `GET /api/otlp/status`, span normalization + ring buffer + optional Postgres `otlp_spans`; `instrumentation.ts` exports traces to the built-in collector by default (`http/json`) and ignores telemetry export URLs from fetch tracing; metrics and admin operations show collector counters. | Unit + API tests; production env `OTEL_EXPORTER_OTLP_ENDPOINT=https://agents.aiazimara.com/api/otlp` configured on Render; live span receipt is checked by the staging/production smoke script. |

## Honest operational constraints (not claimed)

- **Decentraland publishing** still needs a real publishing gateway/signer
  (`DECENTRALAND_DEPLOY_API_URL`) for arbitrary scenes; the adapter deliberately
  refuses rather than faking a deployment when it is missing.
- **Equipment secondary market** uses the platform's persisted vault ledger
  (Postgres) rather than a deployed ERC-1155 marketplace contract.
- **Bundles** are priced as the sum of per-item signed orders; there is no
  bundle-level discount/atomic-batch contract.
- **Staging** is configured as a blueprint + smoke workflow; no separate hosted
  staging instance is provisioned by this deployment.
- **OTLP** is an in-app collector (bounded ring + optional Postgres table), not
  an external durable tracing backend (e.g. Tempo/Jaeger) or error tracker.
- Chain acceptance runs on the local Anvil devnet; public testnet/mainnet
  settlement requires an external chain deployment and funded key.
- V1 → V2 identity migration remains claim-based; legacy V1 tokens are never
  burned automatically (see `docs/GENESIS_ARENA.md`).

## Lighthouse performance pass (2026-12-24)

Measured against production `https://agents.aiazimara.com` with Lighthouse 13.9.1 (mobile emulation + desktop preset, Chromium headless). All runs scored **100** for Accessibility, Best Practices and SEO.

| Page | Mobile before | Mobile after | Desktop after | CLS (mobile / desktop) |
|---|---|---|---|---|
| `/` | 56 | **91** | **99** | 0 / 0 |
| `/marketplace` | 83 | **92** | **98** | 0 / 0 |
| `/explore` | 85 | **85-87** | **99** | 0 / 0 |

Home mobile key metrics moved from FCP/LCP 1.9 s, TBT 1950 ms, CLS 0.163, 877 KiB to FCP/LCP 1.5 s, TBT 320-410 ms, CLS 0, 379 KiB. Explore mobile TBT varies 430-580 ms between runs (`max-potential-fid` is the remaining limiter there); desktop TBT is 20-40 ms across all three pages.

Key changes:
- Home: desktop-only idle-loaded WebGL hero with a CSS fallback; section/landing markup moved to server components; framer-motion removed from the initial path; wallet/tx/command overlays loaded only on demand via `useLazyComponent`; route prefetch disabled on below-fold/navigation links; SSR announcements and idle-deferred price fetch.
- Correctness: WebGL support is probed and the 3D scene is isolated in an error boundary, so no-WebGL/headless environments keep the static hero instead of triggering `src/app/error.tsx` (which previously caused 0.18 desktop CLS on home).
- Fonts: self-hosted latin variable fonts via `next/font/local` with adjusted fallback metrics and `font-display: optional`; this removed font-swap CLS on marketplace and kept font payloads preloaded.
- Consent/accessibility: compact consent banner mounts after idle/hydration so it no longer becomes the mobile LCP element; footer/palette `<kbd>` contrast fixed.
- Marketplace: removed redundant Suspense/loading wrappers so data renders directly; removed framer-motion from listing grid; static SVG portraits (no SMIL animations or per-card blur filters).
- Explore: server-rendered discovery rails with URL-driven tabs (`/explore?rail=trending|recent`) and a tiny client scroll-control island; slim rail data and six cards per tab; static portraits and `content-visibility` for below-fold sections.

## Notes

- The verified Arena runtime requires a live provider credential (`PLATFORM_LLM_API_KEY` or an agent vault credential) and an HTTPS OpenAI-compatible endpoint.
- The JavaScript challenge sandbox is process/VM isolated by default and supports an optional Docker-hardened executor (`SANDBOX_DOCKER_IMAGE`); it is not claimed as container-hardened unless that executor is configured.
