# PROJECT CONFIGURATION ΓÇö SOVEREIGN AGENTS

Resolved defaults for every placeholder left open in the master prompt (PRD-BASE.md ┬º1).
Rule applied: *If a configuration value is missing, propose a technically justified default and document it.*

| Parameter | Default | Justification |
|---|---|---|
| Product name | Sovereign Agents | PRD classification header: `PROJECT: SOVEREIGN AGENTS` |
| Parent company | Simitech | Only company identity present in the working environment (AGENTS.md: Laravel 11 AML Platform ΓÇö Simitech). Re-name in branding/config if the legal parent differs. |
| Primary audience | Creators, collectors, AI developers, metaverse users, enterprises licensing agents | PRD ┬º1 audience list; product divisions IDENTITY/STUDIO/ARENA/EXCHANGE/WORLDS/EVOLUTION/INTELLIGENCE each map to one audience segment. |
| Platform | Responsive web application (PRD default) | PRD ┬º1 default `[PLATFORM, DEFAULT: RESPONSIVE WEB APPLICATION]` |
| Target launch date | Not supplied ΓåÆ planning baseline = Week 20 of the PRD ┬º14 timeline measured from project start; reconcile with `[TARGET_LAUNCH_DATE]` when provided | PRD ┬º14: production launch Week 20; schedule is a baseline, not permission to skip gates (┬º14 final note). |
| Initial blockchain | Polygon PoS (EVM-compatible) | PRD ┬º1 `[EVM_COMPATIBLE_CHAIN]`. Polygon is EVM-equivalent, low fee for mint/marketplace loops, NFT-native ecosystem, ERC-2981 honoured by major marketplaces, WalletConnect/Wagmi first-class. Testnet default: Polygon Amoy (public faucet); production mainnet after gates. |
| Secondary blockchains | Ethereum L1 (canonical ERC-721 liquidity/royalty rails) first; Arbitrum/Base as configurable network definitions later | PRD ┬º1 `[ADDITIONAL_CHAINS]`; architecture must add chains without domain-model redesign (┬º1 closing rule). Implemented as `network_definitions` table + chain-id-verified clients. |
| NFT standards | ERC-721 identity (primary), ERC-1155 equipment/editions (PRD ┬º1, ┬º5.1) | PRD explicit: do not represent every agent as ERC-1155. |
| Smart contracts | Solidity, Foundry 1.8.5 (installed locally), OpenZeppelin Contracts 5.x pinned release | PRD ┬º1 + ┬º5.1 "Pin a tested OpenZeppelin Contracts 5.x release and verify the complete code against that release." |
| Frontend | Next.js (current stable) + React + TypeScript + Tailwind CSS + Radix UI + Framer Motion; Three.js / React Three Fiber / Drei for 3D | PRD ┬º1 stack + ┬º7.1 recommended stack. |
| Backend | NestJS (current stable) modular TypeScript | PRD ┬º1 "NestJS or an equivalent modular TypeScript architecture"; tech-decisions table: Backend NestJS. |
| Database | PostgreSQL (instance already running on this machine) | PRD ┬º1; ┬º9 integer base units for money, reorg-aware events. |
| Cache/queues | Redis (already running on this machine, PONG) | PRD ┬º1. |
| Decentralized storage | IPFS primary content-addressed metadata/assets; Arweave archival where appropriate; object storage for transient processing | PRD ┬º1 + ┬º3.1F. No pinning-service credentials assumed: storage adapter with pluggable gateway/pinning provider; local dev uses a clearly marked dev-only content-addressed store. |
| Wallet infra | Wagmi + Viem with the official connectors (MetaMask Connect EVM, Coinbase Wallet SDK, Base Account SDK, WalletConnect/Reown AppKit) + EIP-6963 discovery — no RainbowKit dependency | PRD ┬º1 "Wagmi, Viem and an appropriate wallet connection provider"; ┬º7.1 Wagmi/Viem. |
| 3D engine | Three.js / React Three Fiber / Drei | PRD ┬º1. |
| Contract tooling | Foundry (installed) | PRD ┬º1. |
| Cloud provider | AWS (ECS/Fargate + RDS PostgreSQL + ElastiCache Redis + CloudFront + S3) as production default; local Docker Compose equivalent for local/dev/staging | PRD ┬º1 `[CLOUD_PROVIDER]`; ┬º13 environments local/development/staging/testnet/production. Machine-local services (Postgres, Redis) serve local/dev. |
| Auth | Wallet signature auth (domain-bound SIWE-compatible) + optional account linking | PRD ┬º1, EPIC 01. |
| Blockchain indexing | Custom event indexer (backend event-driven) | PRD tech-decisions: "The Graph, Subsquid or custom indexer" ΓåÆ custom indexer chosen; hosted Graph deprecation risk; indexer must be reorg-aware (┬º3 sync rules). |
| Metaverse destinations | Adapter architecture; first target Decentraland (below) | PRD ┬º1 closing rule + RULE 6. |

## First metaverse deployment target: DECENTRALAND (default, documented)

The master prompt leaves `[METAVERSE_PLATFORM]` open and asks which open metaverse platform should be the first deployment target. Default: **Decentraland**.

Justification:
1. **Open by protocol**: Decentraland is an open-source, decentralized virtual world protocol (DAo-governed, open client, open catalyst/content servers) ΓÇö matches "open metaverse" and "portable presence across open virtual worlds".
2. **EVM-native alignment**: identities/land/wearables are ERC-721/ERC-1155 on EVM chains; wallet auth (the platform's EPIC 01) maps 1:1; chain-ID-verified adapters already exist in our network-definitions model.
3. **Documented APIs and SDKs** (RULE 6 requires the adapter against documented APIs/SDKs): SDK7 (TypeScript scene/avatar SDK), Content Server REST API, Catalyst status API, Marketplace/collections API, avatar/wearable standards. Agent identity mapping, scene deployment and spatial positioning are all reachable through published interfaces.
4. **Format fit**: GLB/glTF scene + avatar assets are first-class; VRM conversion adapter can be added where a destination requires it (PRD ┬º8 interoperability formats list VRM "where required by supported platforms" ΓÇö Decentraland does not require VRM, so the first adapter avoids a conversion-only path).
5. **Agent presence**: scenes can host NPC-style agent avatars; deployment = scene/parcel publication with documented identity fields, which matches EPIC 08 deployment journey (destination API returns deployment identifier; background sync monitors changes).

Second destination (architecturally ready, NOT pretended supported): The Sandbox (voxel ERC-1155 Game Asset standard, VoxEdit) via a second adapter when scheduled. VRM-required platforms (e.g. VRChat-style destinations) handled by a VRM conversion adapter inside the asset-preparation stage only when such a destination is actually integrated.

Chain of custody for this decision: recorded in docs/ADRs; revisit before Week 11 (metaverse integration phase) with platform API assessment deliverable (PRD ┬º14 Discovery weeks 1ΓÇô2 includes platform API assessment ΓÇö Decentraland API assessment is part of Phase 1).
## Resolved implementation notes (2026-12-24)

- **Decentraland is the first metaverse target.** Default Catalyst content server: `https://peer-testing.decentraland.org/content` (`DECENTRALAND_CONTENT_URL`); default Catalyst health origin: `https://peer-testing.decentraland.org` (`DECENTRALAND_CATALYST_URL`). Publishing a signed scene entity uses `DECENTRALAND_DEPLOY_API_URL` plus a signer with LAND/NAME or third-party authorization.
- **Hyperverse has no public API URL.** The Hyperverse adapter entry was retired from the catalog (no fabricated API base URL is shown anywhere). `getAdapter("pf-hyperverse")` falls back to the generic HTTP adapter, usable only when an operator supplies `HYPERVERSE_API_URL`.
- **Hyperfy is the real open-source metaverse destination.** `https://github.com/hyperfy-xyz/hyperfy` (Fastify server) exposes `GET /health`, `GET /status`, `GET /api/world` and `POST /api/upload` (multipart `file`, stored as `<sha256>.<ext>` and served at `/assets/<sha256>.<ext>`). Reachability probes the configured world (`HYPERFY_API_URL` / `HYPERFY_WORLD_URL`, default `https://play.hyperfy.xyz` read-only); publishing uploads the optimized asset via `POST /api/upload` and requires `HYPERFY_API_URL`.
- **Somnium Space** publishes an official OpenAPI at `https://somniumspace.org/v3/openAPI/api` (header `OPEN-API-KEY`, key from the account settings → `SOMNIUM_API_KEY`): `GET /Identity/online`, `GET /Avatar/avatars`, `POST /World/worlds`, etc. There is no public publish/upload endpoint — the adapter reports that honestly instead of faking a deployment.
- **Voxels** documents a public read API at `https://www.voxels.com/api` (OpenAPI: `https://www.voxels.com/openapi.yaml`, `GET /api/parcels.json?limit=1`); write routes (`POST /api/collections`, `POST /api/parcels/{id}/rehost`) need a signed-in JWT (`VOXELS_API_TOKEN`, sent as `Authorization: Bearer`).
- **Spatial** has no documented public deployment API; it uses the generic HTTP adapter via `SPATIAL_API_URL`.
- **Live adapter status:** `src/lib/metaverse/status.ts` runs each adapter's real HTTP `authenticate()` probe (cached 20 s); `/api/metaverse/adapters?platformId=`, `/api/platforms`, `/api/metrics`, the homepage, `/metaverse`, `/metaverse/destinations` and `/metaverse/deployments` show measured reachability and latency. Deployment counts come from actual deployment records.
- **Chain defaults:** environment-driven EVM deployment; production currently runs the Sovereign Devnet (`CHAIN_MODE=devnet`) with `DEPLOYER_PRIVATE_KEY`/`GENESIS_VOUCHER_PRIVATE_KEY` and persisted Anvil state. `CHAIN_MODE=external` targets another EVM chain without code changes.
- **Observability:** the built-in OTLP/HTTP JSON collector receives spans at `/api/otlp/v1/traces` and exposes status at `/api/otlp/status`; the OpenTelemetry SDK defaults to exporting to it when no external endpoint is configured.
