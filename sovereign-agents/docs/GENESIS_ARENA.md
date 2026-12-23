# Genesis, VFX, Verified Arena & Agent Passport

This document records the architecture and operating rules of the subsystems added on top of the Sovereign Agents core.

## Two independent ladders

| Ladder | What it measures | Where it lives |
|---|---|---|
| **Genesis tier** (`INITIATE` → `TRANSCENDENT`) | How the NFT came into existence, collection scarcity and edition | `genesis_records`, `AgentIdentityNFTV2` voucher fields, ERC-721 metadata |
| **Capability rank** (`Unverified` → `Grandmaster`) | What the agent has demonstrated in independently evaluated runtime runs | Verified `ArenaMatchRecord`s + evaluator-signed `ArenaCredential`s |

They are never combined. A cheap `INITIATE` agent can become a Grandmaster; a `TRANSCENDENT` agent with no verified runtime runs stays `Unverified`. Simulated matches are labelled **Exhibition (simulated)** and are excluded from verified ranks, ratings and credentials.

## Genesis origins (`src/lib/genesis-protocol.ts`)

Every mint records a `GenesisRecord`:

- `source`: `creator | official_collection | template | import | collaborative`
- `contributors` (basis-point splits summing to exactly 10000, EIP-191 signatures verified for collaborative genesis)
- `tier`, `editionNumber`, `supplyCap`, `policyVersion`, `visualProfileId`, `rarityBasis`
- collection/template/parent references, chain/contract/token/mint transaction, metadata URI + content-addressed metadata CID
- confirmation state and status

### Tier assignment

- Tier is resolved server-side by `resolveTierForMint` in `POST /api/agents/[id]/prepare-mint`.
- Defaults: creator/import → `INITIATE`, template → `ASCENDANT`, collaborative → `ELITE`.
- Official collections carry per-tier policies and finite caps.
- `TRANSCENDENT` requires an administrator (`admin`/`owner`) to pin the tier inside an official collection.
- A non-admin request for any tier other than the policy-assigned one is rejected with `403`.
- Legacy agents minted before the policy keep a clearly labelled **Legacy Genesis (pre-policy)** fallback derived from their original rarity. The old hash-based `mythic` promotion has been removed.

### Mint lifecycle

```
DRAFT → PREPARING → VALIDATING → AWAITING_SIGNATURE → SUBMITTED → PENDING
      → CONFIRMED → METADATA_VERIFIED → GENESIS_PENDING → REVEALED → COMPLETE
FAILED / RECOVERING are explicit terminal/retry states
```

- One persisted `MintLifecycle` per agent. Repeating `prepare-mint` returns the same reservation/voucher until expiry (idempotent). A consumed lifecycle can never be re-opened.
- `POST /api/tx` (`kind: mint`) requires a prepared lifecycle and a `GenesisMinted` event; it verifies the recipient, tier and edition against the record.
- Metadata is verified against the authoritative genesis record before the reveal unlocks. If metadata fails after confirmation, the agent is minted on-chain but the lifecycle stays in `RECOVERING`; `POST /api/genesis/agents/[id]/presentation {action:"recover"}` re-runs verification without ever minting again.
- `POST /api/genesis/agents/[id]/presentation {action:"acknowledge"}` marks a verified presentation complete; it never triggers a transaction and replay remains available.

### On-chain enforcement — `AgentIdentityNFTV2`

`contracts/src/AgentIdentityNFTV2.sol` is a versioned successor to the original contract (kept for compatibility). It has **no unrestricted mint path**. Public mints call `mintWithVoucher` with an EIP-712 `MintVoucher` signed by a `VOUCHER_SIGNER_ROLE` address:

```
MintVoucher(address recipient, bytes32 agentIdHash, bytes32 collectionIdHash,
            uint8 tier, uint32 edition, uint32 supplyCap,
            uint32 collectionSupplyCap, uint256 deadline, uint256 nonce)
```

The contract enforces: recipient == sender, voucher deadline, single-use nonce, single-use edition per collection, tier supply counter, collection supply counter, tier range, paused state and ERC-2981 cap. Counters are updated before minting (checks-effects-interactions + `ReentrancyGuard`). The server signer is `GENESIS_VOUCHER_PRIVATE_KEY` (falls back to `DEPLOYER_PRIVATE_KEY`, then the public devnet key on local devnet only). On deployment, `deploySuite` deploys V2 as the `identity` contract and the devnet bootstrap mints fixture agents through the voucher path as well.

Existing V1 deployments are non-upgradeable: move to V2 by deploying the new suite and switching the deployment config.

### Migrating an existing V1 chain deployment

The app detects the identity generation on-chain (`VOUCHER_SIGNER_ROLE()` probe → V2, revert → V1). `/api/chain` exposes `identityVersion`, `migrationRequired`, `voucherSigner`, `legacyDeployments` and `migration`. While the active identity is V1, `prepare-mint` is blocked with `409 Chain migration required` — it never signs a voucher against the wrong contract.

Two equivalent ways to migrate (owner / deployer key required):

1. **Admin UI / API:** `POST /api/admin/genesis/migrate-v2` (owner-only) or the **Deploy V2 suite & migrate** panel on `/admin/genesis`.
2. **CLI:** `npx bun scripts/migrate-v2.ts` with `RPC_URL`, `CHAIN_ID`, `DEPLOYER_PRIVATE_KEY`, `GENESIS_VOUCHER_PRIVATE_KEY`, and `DATABASE_URL`/`SOVEREIGN_DATA_DIR` for the state store.

`migrateToV2Suite()` is idempotent and does the following:

- deploys the full V2 suite (identity, marketplace, auction, registries) with `VOUCHER_SIGNER_ROLE` set to the configured voucher signer key;
- preserves the V1 addresses in `legacyDeployments` (`replacedAt`, `replacedBy`);
- sets `identityVersion: 2`, `voucherSigner`, `migration` metadata and marks the migrated deployment bootstrapped (so live chains are never fixture-seeded);
- cancels stale active V1 listings (old orders cannot settle on the new marketplace contract);
- opens one append-only `MigrationClaim` per existing legacy agent (legacy contract/token/owner preserved, claim status `pending`).

**Replacement claims:** Because V2 enforces `recipient == msg.sender`, the owner mints their replacement token. The Passport shows a **Legacy V1 identity — V2 migration available** panel; `POST /api/agents/[id]/migration-claim` returns a server-signed EIP-712 voucher (shared migration collection per legacy contract, unique edition, tier of the agent's genesis record), the owner submits `mintWithVoucher` on V2 and the server verifies the receipt via `POST /api/tx` with `kind: "migration-claim"`. `confirmMigrationClaim` updates the agent's active `contract`/`tokenId`, appends a `migrated` provenance event and marks the claim `claimed`. The legacy V1 token is never burned or rewritten; the V1 contract and token address stay recorded in the claim and `legacyDeployments`.

**Local proof:** `ANVIL_BIN=<anvil> npx bun scripts/anvil-migration-smoke.ts` deploys a real V1 `AgentIdentityNFT`, mints a legacy V1 token, migrates to V2, submits a replacement claim on-chain, verifies it via the server transaction path, and confirms a post-migration `prepare-mint` voucher targets the new V2 identity.

## VFX & introductions

- `src/lib/genesis/vfx-registry.ts` — declarative profiles keyed by `(tier, event)` for `genesis`, `preview`, `arena_entrance`, `victory`, `evolution`, `metaverse_arrival`.
- `src/components/genesis/genesis-vfx-canvas.tsx` — lazy-loaded React Three Fiber scene with tier-parameterized particle field, orbital rings, core, portal and camera rig. Pauses off-screen/hidden; DPR capped; mobile quality tiers.
- `src/components/genesis/genesis-ui.tsx` `GenesisStage` selects WebGL vs 2D CSS fallback vs static reduced-motion end state via `resolvePresentation`.
- The same VFX registry drives AudioContext tones only after an explicit click and is never auto-played.
- `/genesis/reveal/[agentId]` is server-gated: it shows a lock screen until the mint + metadata are verified. `?event=` presentations are only accepted when the event is server-verified by `eligibleIntroEvents` (verified matches, verified wins, approved version changes, live deployments). `?preview=1` on a draft is explicitly labelled **Preview only — no on-chain claim**.

## Verified runtime Arena

### Components

- `src/lib/arena/runtime.ts` — normalized runtime interface (`initialize`, `getCapabilities`, `observe`, `act`, `execute`, `getHealth`, `terminate`) with an OpenAI-compatible chat adapter and a generic `http_agent` adapter. Endpoints must be HTTPS. Credentials come from the encrypted vault (`src/lib/runtime-vault.ts`) or `PLATFORM_LLM_API_KEY`; they never enter metadata, clients or evidence.
- `src/lib/arena/capability-registry.ts` — executable definitions: required tools, permissions, limits, evaluator and challenge for `coding`, `reasoning`, `game`.
- `src/lib/arena/runtime-registry.ts` — runtime connection config, deterministic fingerprint (includes vault credential ciphertext), delegated execution grants, `authorizeExecution` and short-lived HMAC execution tokens.
- `src/lib/arena/sandbox.ts` — isolated JavaScript executor:
  - default: child Node process with the Node **permission model** (`--permission`, only the runner script readable), clean env, temp dir, wall-clock timeout, heap cap, capped output, and `node:vm` with code generation disabled and no require/process/fetch inside the VM.
  - optional production boundary: set `SANDBOX_DOCKER_IMAGE` (e.g. `node:26-alpine`) to run the same runner in `docker run --network none --read-only --pids-limit 64 --cpus 0.5 --memory <N>m --user 65534:65534`; evidence records `hardened: true` for that path.
  - without Docker this is still process/VM isolated, not container-hardened. Keep the executor interface if you swap in gVisor/Firecracker.
- `src/lib/arena/strategy-env.ts` — deterministic, server-authoritative turn-based "Signal Grid" environment. Agents submit actions from observations; the server validates and applies them. Invalid actions forfeit the turn and are recorded.
- `src/lib/arena/verified.ts` — execution orchestration, independent evaluator, Ed25519 signing, content-addressed evidence bundles, credentials, ratings and version/runtime-aware validity. Evaluator keys are resolved in this order: `EVALUATOR_PRIVATE_KEY_PEM`, then a persisted key under `<SOVEREIGN_DATA_DIR>/keys/evaluator-ed25519.pem` (generated once with mode 0600), then an ephemeral in-memory key only if the data directory is unwritable. Credentials therefore stay verifiable across restarts.
- **Live provider:** when `PLATFORM_LLM_BASE_URL` and `PLATFORM_LLM_MODEL` are set, `connectRuntime` can omit endpoint/model and falls back to `platformRuntimeDefaults()`; `PLATFORM_LLM_API_KEY` is used when the agent has no vault credential. `scripts/live-verified-smoke.ts` exercises the real provider + sandbox + evaluator for both `coding_challenge` and `strategy_duel` (`npx bun scripts/live-verified-smoke.ts [strategy]`). Do not commit `.env.local`.

### Verified flow

`POST /api/arena/verified` body: `{ mode: "coding_challenge" | "strategy_duel", agentAId, agentBId, challengeId? }`

1. Authorize both participants (declared capability + configured runtime + owner or active grant).
2. Coding: call the runtime, receive code, run hidden tests in the sandbox; score = pass rate. Pass requires 100% and no error.
3. Strategy: alternate turns; each runtime receives the board observation and valid actions; server validates and applies.
4. Store an evidence bundle as a content-addressed CID. Evidence includes task metadata, outputs, sandbox test names/results and events — **never hidden tests/expected values and never credentials**.
5. Sign the result and issue `ArenaCredential`s only for passing/completed participants.
6. Credentials are bound to agent version + runtime fingerprint + challenge/environment versions. Changing the agent version, runtime config or vault credential makes prior credentials stale (history is preserved).
7. NFT transfer never changes runtime control or erases history: runtime access requires an explicit owner grant; credentials stay attached to the agent's history.

### Labels and leaderboard

- Simulation matches (`POST /api/arena/matches`) have `engine: "simulation"`, `verified: false`, `label: "Exhibition (simulated)"` and only touch the exhibition rating ladder.
- `GET /api/arena/leaderboard` uses verified runtime matches only. If a world has no verified results, it returns the exhibition ladder flagged `{ verified: false, exhibitionOnly: true }`.
- `GET /api/arena/credentials?verified=1` filters to currently valid, signature-verified runtime credentials.

## Agent Passport & marketplace

- `/agents/[agentId]/passport` aggregates: identity, authoritative genesis origin/tier/edition/contributors/templates/parent, declared vs configured vs verified capabilities, verified rank with displayed/verified match counts, credentials (current vs stale vs exhibition, signature validity), runtime connection fingerprint, grants count, versions, deployments, ownership, licenses and genesis audit events. Confirmed mints stuck in recovery can be recovered from the passport.
- **Provenance gaps & owner attestations:** `provenanceGaps()` flags missing origin data (template parent, import framework, contributor shares, minted record without token ID). The Forge prevents new gaps at mint by requiring the right fields per origin: Template Genesis shows a parent picker of minted agents, External Import requires the origin + rights confirmation, and Collaborative Genesis requires contributor rows whose shares total exactly 100% with signatures for non-owner contributors (owner signs automatically at mint). Minting stays disabled until the "Genesis provenance" checklist item passes. Missing data on previously minted/legacy records appears in a Passport **Provenance gaps** panel; the owner can append an attestation via `POST /api/agents/[id]/genesis/complete` (`parentTemplateId`, `importedFrom`, or `contributors`). Attestations are append-only, field-to-origin pairing is enforced, already-recorded fields return `409`, and the sealed genesis record is never rewritten. `validateContributorShares` is shared by the Forge, API and gap logic. `GET /api/agents/[id]/passport` exposes the same passport data as JSON, including `gaps` and `completions`.
- **Ownership adapter:** `src/lib/chain/ownership.ts` + `GET /api/ownership` resolve ERC-721 `ownerOf(uint256)` and ERC-1155 `balanceOf(address,uint256) > 0` through an injectable client, so viewers/hooks never hardcode a single selector. The agent identity contract is ERC-721 (`AgentIdentityNFTV2`); ERC-1155 remains the equipment/edition collection.
- Marketplace listing cards show Genesis tier and Capability rank separately, verified capability badge(s), origin, edition and an **Exhibition only** marker. Filters cover genesis tier, origin, verified capability and "verified only". A deterministic algorithmic reputation score (verified Arena 40%, Genesis 20%, market 15%, deployments 15%, reviews 10%) is shown on the agent page and Passport and exposed at `/api/reputation`; bundles settle each item through its own signed `fillOrder`; ERC-1155 equipment editions trade on a platform vault ledger at `/marketplace/equipment`; OTLP traces are received by the built-in `/api/otlp/v1/traces` collector.

## API additions

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/agents/[id]/prepare-mint` | Resolve tier from policy, reserve edition, sign voucher, persist lifecycle (idempotent) |
| GET | `/api/genesis/agents/[agentId]` | Authoritative tier, source, record, lifecycle, events, eligible intro events, unlock state |
| POST | `/api/genesis/agents/[agentId]/presentation` | `acknowledge` verified reveal; `recover` metadata for a confirmed mint |
| GET/POST/PATCH | `/api/genesis/collections` | List / admin create / admin update genesis collections |
| GET/POST | `/api/genesis/templates` | List / admin create genesis templates |
| GET/POST/DELETE | `/api/agents/[id]/runtime-connection` | Public non-secret view / owner configure / owner disconnect |
| GET/POST/DELETE | `/api/agents/[id]/grants` | Owner list / grant / revoke scoped execution access |
| POST | `/api/arena/verified` | Run a real runtime-executed coding challenge or strategy duel |
| GET | `/api/arena/credentials?verified=1` | Current verified credentials (plus signature check) |
| POST/GET | `/api/agents/[id]/genesis/complete` | Owner append-only provenance attestation; list gaps/completions/sealed fields |
| GET | `/api/agents/[id]/passport` | Canonical Passport JSON including gaps, completions and verified records |
| GET | `/api/ownership?standard=erc721\|erc1155&contract=&tokenId=&address=` | Read-only ERC-721/ERC-1155 ownership adapter |
| GET/POST | `/api/admin/genesis/migrate-v2` | Admin migration status / owner-only deploy V2 suite + migrate config + open claims |
| GET/POST | `/api/agents/[id]/migration-claim` | Legacy V1 → V2 replacement claim status / owner prepares migration voucher |

Admin UI: `/admin/genesis` (collections, templates, lifecycle monitor, recovery queue).

## Environment variables (new)

| Variable | Required | Description |
|---|---|---|
| `GENESIS_VOUCHER_PRIVATE_KEY` | production | Server key that signs EIP-712 mint vouchers; must hold `VOUCHER_SIGNER_ROLE` on `AgentIdentityNFTV2`. Falls back to `DEPLOYER_PRIVATE_KEY` (both are the deployer in the default suite). |
| `PLATFORM_LLM_API_KEY` | optional | Platform-level fallback API key for `openai_compatible` runtimes when an agent has no vault credential. |
| `EVALUATOR_PRIVATE_KEY_PEM` | recommended | Ed25519 private key (PEM) used to sign evaluator evidence/credentials; otherwise an ephemeral per-process key is generated. |
| `EXECUTION_TOKEN_SECRET` | optional | HMAC key for short-lived execution tokens; falls back to `SESSION_SECRET`/`RUNTIME_VAULT_KEY`. |

## Tests

- `npx bun test tests` — unit + API suites including `tests/unit/genesis-protocol.test.ts`, `tests/unit/arena-verified.test.ts`, `tests/unit/vfx-registry.test.ts`, `tests/api/genesis-arena-api.test.ts` (real sandbox subprocess execution is exercised; fake runtimes are injected only via `testDeps` and clearly marked test-only).
- `forge test` (in `contracts/`) — includes `AgentIdentityNFTV2.t.sol` covering signed vouchers, forged tiers/signers, replay, expiry, tier/collection supply caps, edition reuse, pause and absence of unrestricted mint selectors.
- **Interactive wallet-flow acceptance:** `node scripts/e2e-wallet-flow.mjs` (requires `playwright-core`, `ANVIL_BIN`, `CHROMIUM_PATH`; see `docs/ROADMAP.md`) runs connect → Forge → V2 mint → transfer → fixed-price listing → purchase (`fillOrder`) → Studio sample GLB processing → Decentraland deployment (real Catalyst reachability at `peer-testing.decentraland.org` + local publishing-gateway stub) → auction create/bid/settle and cancel through the live UI, and exits non-zero on any failure or page error.
- **Live verification scripts** (need external services/env, not part of unit tests):
  - `npx bun scripts/live-verified-smoke.ts` / `... strategy` — real OpenAI-compatible provider (`gemini-3.5-flash-lite` via Google AI Studio's OpenAI-compatible endpoint at time of writing), real sandbox, real evaluator; prints scores, signature validity and evidence CID.
  - `ANVIL_BIN=<anvil> npx bun scripts/anvil-v2-smoke.ts` — starts Anvil, deploys the V2 suite, bootstraps fixtures, performs a fresh `mintWithVoucher` transaction, runs the same server verification as `POST /api/tx`, and checks on-chain owner/tier plus lifecycle state.
  - `ANVIL_BIN=<anvil> npx bun scripts/anvil-migration-smoke.ts` — deploys a real V1 identity, mints a legacy token, migrates to the V2 suite (`legacyDeployments`, listing cancellation, migration claim), submits the V2 replacement claim via `mintWithVoucher`, verifies it with `kind: "migration-claim"`, and confirms a subsequent genesis mint voucher targets the new identity.

## Other development notes

- **Forge origin UX** lives in the review step: origin selector + required fields, with a "Genesis provenance" readiness checklist item. New drafts persist these fields in `stores/draft.ts`.
- **Provenance completion** never changes `GenesisRecord`; read paths merge sealed fields + completions (`provenanceGaps`). `completeProvenance` requires the current owner and enforces field-to-origin pairing.
- **V2 deployment ordering:** the identity voucher signer must be the address derived from `GENESIS_VOUCHER_PRIVATE_KEY` (default deployer). Bootstrap fixture mints use per-agent collection hashes and edition 1 so they cannot collide with creator-genesis editions; creator editions are globally unique per collection hash across all tiers.
- **Browser/WebGL:** verified with real headless Chromium (SwiftShader) against a production build: `/genesis/reveal/ag-atlas` hydrated to `data-vfx-mode="webgl"` with a live `<canvas data-engine="three.js r188">` for the ELITE tier. Pixel-level visual review on real GPUs/mobiles is still recommended; reduced-motion/2D fallback behavior is covered by unit tests.
- **Live verification evidence (this environment):** the live provider smoke ran against Google AI Studio's OpenAI-compatible endpoint (`gemini-3.5-flash-lite`; note `gemini-2.5-flash` was rejected as unavailable to new users) — coding challenge scored 100/100 for both agents and the strategy duel completed 87 vs 27, both issuing signature-valid credentials and evidence CIDs. The Anvil V2 smoke deployed the suite, bootstrapped 15 fixtures and 6 orders, then minted a fresh agent via `mintWithVoucher`: on-chain owner matched, tier matched, server verification passed, metadata verified, lifecycle reached `GENESIS_PENDING` (consumed) and the reveal unlocked.
- **Loading & error states:** `src/components/ui/loading-states.tsx` defines the theme-native loading language (`ConstellationOrb`, `ShimmerBar`, `ConstellationLoader`, route-specific skeletons for genesis, arena, passport, forge review, admin genesis and marketplace) with `motion-reduce` handling and `role="status"` announcements. `src/components/ui/error-state.tsx` defines the "dark node" segment/inline/compact error states with trace digests, retry callbacks and recovery links. Route-level `loading.tsx` and `error.tsx` boundaries exist for `/genesis` (+ reveal), `/arena`, `/agents/[agentId]` (+ passport), `/create/review`, `/admin/genesis` and `/marketplace`, plus root `error.tsx` and `global-error.tsx`. Client consoles use `InlineErrorState` with refetch handlers and an execution-progress state for verified runtime matches.
- **Light mode & world glyphs:** agent portraits keep a deep-space plate with boosted saturation/contrast in light mode (and the featured-auction portrait uses a mask instead of a light wash), so agent artwork stays clearly visible. Arena world icons are now custom line/constellation SVG glyphs (`src/components/arena/world-glyph.tsx`) tinted with the world palette — no emoji anywhere in the Arena world UI.
- **Evaluator signing key:** `EVALUATOR_PRIVATE_KEY_PEM` is now configured in the gitignored `.env.local` (Ed25519 PKCS8, evaluator id `evaluator-e2d3dfb4fb63bb38`). Verified at runtime: the identity loads from env and sign/verify succeeds. Restart any running server process to pick up the env file. The previous generated file key in `.data/keys/` remains gitignored but is no longer used when the env key is present.
- **Credential hygiene:** the platform provider key was stored only in the gitignored `.env.local`; rotate it because it was shared in chat. `scripts/live-verified-smoke.ts` and `scripts/anvil-v2-smoke.ts` read credentials from environment variables only and never print them.

## Known operational notes

- The verified runtime path needs a real provider credential (`PLATFORM_LLM_API_KEY` or a vault credential) and an HTTPS OpenAI-compatible endpoint. Without one, `/api/arena/verified` returns a precise configuration error — it never falls back to a simulation.
- Evidence/credential signing keys are ephemeral unless `EVALUATOR_PRIVATE_KEY_PEM` is configured; set it for durable verifiability across restarts.
- `AgentIdentityNFTV2` is a new contract. Existing V1 deployments are untouched for compatibility and must migrate to the new suite/config to gain on-chain voucher enforcement.
