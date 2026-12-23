# Sovereign Agents — Roadmap & Staged Gaps

Updated: 2026-12-24

This file tracks what has actually been verified end-to-end versus what is intentionally staged. Nothing in **Staged** is claimed as implemented or production-ready.

## Verified in live UI acceptance

**Run:** 2026-12-24 — fresh Anvil devnet (chain 31337) + production Next build + real headless Chromium (Playwright) driving the actual UI. Script: `scripts/e2e-wallet-flow.mjs`.

| Step | Evidence from the run |
|---|---|
| Connect wallet | Devnet #0 (`0xf39F…2266`) connected through the Connect modal + SIWE signature; session cookie confirmed by `/api/profile`. |
| Create in Forge | Agent created through `/create/identity` → `/create/review`; Genesis provenance checklist 7/7; Creator Genesis selected. |
| Mint | `prepare-mint` → `AgentIdentityNFTV2.mintWithVoucher`; minted token **#15** on identity `0x5fbdb2315678afecb367f032d93f642f64180aa3`; server verified the receipt/metadata and persisted `minted`. |
| Transfer | Agent detail → Transfer modal → on-chain `transferFrom` to devnet #1 (`0x7099…79C8`); server ownership reconciled to recipient. |
| Listing | Switched to devnet #1; List for sale fixed price **1.25 ETH**; approval tx → signed EIP-712 order → active listing `ls-ibcyo3ktbw` with order present. |
| Purchase | Switched to devnet #0; `Buy now` → `BuyConfirmModal` → `AgentMarketplace.fillOrder`; server verified receipt; agent owner reconciled to `0xf39F…2266`; listing sold. |
| 3D asset | Studio → Assets → **Process sample GLB**; real GLB pipeline returned optimized CID `bafkreidas3anqgstq7x66x57fb4hu2a6blfva4idcebxleqmguo4figlzu` and persisted it via assets-state. (Before this step, deployment correctly refused with “No processed asset CID — upload a 3D model in the Studio first”.) |
| Deploy | Metaverse → Deploy agent → Hyperverse → compatibility checks passed → deployment `dp-knbr8kl0ps`, status `live`, remote id `hv-e2e-my0ml0po`. |
| Console health | `consoleErrors: []`, `pageErrors: []`. |

**Honest scope of the deploy step:** the destination was a local **Hyperverse-compatible HTTP stub** configured through `HYPERVERSE_API_URL`, so the UI → API → adapter → HTTP → DB path is real, but it was not a deployment to the live Hyperverse network. The agent was also minted/transferred/listed/bought on the local Anvil devnet, not mainnet or a public testnet.

**Re-run locally:**

```bash
npm install --no-save --package-lock=false playwright-core
ANVIL_BIN=<path-to-anvil> CHROMIUM_PATH=<path-to-chromium> node scripts/e2e-wallet-flow.mjs
```

## Open decision (answered)

**First metaverse deployment target:** **Decentraland**, as recorded in `PROJECT_CONFIG_ADR.md`.

- Decentraland is an open, EVM-native protocol with documented SDK7, Content Server/Catalyst APIs and GLB/glTF-first assets.
- The existing Decentraland Catalyst reachability/validation adapter is the first destination adapter. Publishing a signed scene entity requires `DECENTRALAND_DEPLOY_API_URL` plus a signer identity, so live entity publishing is only claimed once that endpoint is configured.
- Hyperverse and generic HTTP deployment adapters remain available as additional destinations behind the same provider-agnostic interface. The local wallet-flow acceptance used a Hyperverse-compatible stub only to exercise the UI → API → adapter → HTTP → DB path end to end.
- Existing EVM chain configuration stays environment-driven (Sovereign Devnet for local acceptance; `CHAIN_MODE=external` for another EVM chain). The initial chain is not treated as permanent; the production target chain is documented in `PROJECT_CONFIG_ADR.md`.

## Staged — not claimed implemented

| Item | Current state | Why staged |
|---|---|---|
| **Auction UI wiring acceptance** | `AgentAuction` contract, ABI, tx-service kinds (`auction-create`, `auction-bid`, `auction-settle`, `auction-cancel`) and trade-panel wiring exist. | The fixed-price wallet-flow acceptance does not exercise bid/settle/cancel through the live UI. Treat as staged until an interactive auction acceptance run passes. |
| **Bundles** | No bundle order/settlement implementation. | Requires multi-token order schema, bundle signing/settlement and marketplace UI. |
| **Equipment marketplace** | ERC-1155 equipment collection contract, compatibility checks and per-agent loadout library exist. | No secondary marketplace or trading flow for equipment. |
| **Algorithmic reputation** | Verified Arena credentials, per-world ratings and capability ranks are real and evaluator-signed. | No separate general-purpose algorithmic reputation service; do not conflate Arena performance with a universal score. |
| **Staging environment** | Environment-driven chain/provider configuration and local testnet support exist. | No dedicated deployed staging environment with production-mirroring infrastructure. |
| **OTLP collector** | `/api/health`, `/api/metrics`, request IDs, `@vercel/otel` instrumentation and admin operations view exist. | No external OTLP collector, tracing backend or error tracker configured. |

## Notes

- The verified Arena runtime requires a live provider credential (`PLATFORM_LLM_API_KEY` or an agent vault credential) and an HTTPS OpenAI-compatible endpoint.
- The JavaScript challenge sandbox is process/VM isolated by default and supports an optional Docker-hardened executor (`SANDBOX_DOCKER_IMAGE`); it is not claimed as container-hardened unless that executor is configured.
- V1 → V2 chain migration is implemented and exercised on a real Anvil devnet; see `docs/GENESIS_ARENA.md`.
