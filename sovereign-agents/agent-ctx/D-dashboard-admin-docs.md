# Task D — Creator/Collector Dashboard, Admin Console, Docs

## Scope delivered (15 routes, all verified 200)

### Dashboard (7 routes + shared layout)
- `src/app/dashboard/layout.tsx` — server layout; grid `lg:grid-cols-[240px_1fr]`, pt-28 wrapper, sticky sidebar (top-28).
- `src/components/dashboard/sidebar.tsx` — client sidebar nav (Overview/Agents/Collections/Activity/Earnings/Licenses/Settings) with lucide icons, active state via usePathname; mobile horizontal chip row.
- `/dashboard` (`overview.tsx`) — Command Deck: greeting + wallet AddressChip / gold "Demo portfolio" Badge; client-fetch `/api/analytics?address=`, `/api/agents`, `/api/activity?limit=100`; 5 Stat cards; 3 Sparkline panels (portfolio/volume/earnings series consts); "Your agents" horizontal mini-card rail with portraits; 10 ActivityRows with agent-name map; quick-action Buttons (/create, /metaverse/deployments, /dashboard/licenses, /marketplace); earnings teaser panel.
- `/dashboard/agents` (`my-agents.tsx`) — Owned/Drafts Tabs; AgentCard grid + per-card action row (View/Studio/Transfer/List); Transfer modal with `^0x[a-fA-F0-9]{40}$` validation, `runTx` kind "transfer" payload {agentId, to}, refetch + toast on success (guards unconnected wallet with error toast); portfolio stat panels; EmptyState CTA /create.
- `/dashboard/collections` (`collections-view.tsx`) — client-side `seedCollections()` (no collections API exists); "In your portfolio" computed from owned agents' collectionId; "All collections"; cards with AgentPortrait banner, verified ShieldCheck, floor EthPrice, volume, item count; link /collections/[id].
- `/dashboard/activity` (`activity-feed.tsx`) — filter chips (All/Mints/Sales/Lists/Offers/Transfers/Deploys/Licenses), search by agent name/actor/detail, ActivityRow list, client-side "Load more" (15/step) + count footer.
- `/dashboard/earnings` (`earnings.tsx`) — stats (total royalties, license revenue, pending 0.84, +12.4% 30d); royalty-events DataTable derived from /api/licenses (issued on owned agents) + sale royalties computed from royaltyBps via /api/activity; revenue-by-agent rows with mini portrait + share bar; payout panel (AddressChip + threshold Select + Withdraw → toast); monthly Sparkline.
- `/dashboard/licenses` (`licenses-desk.tsx`) — stats (active/expired/total revenue); Issue-license modal (agent Select of owned non-draft agents, licensee address validated, LICENSE_TYPES select with blur hints, scope, optional revenue ETH) → POST /api/licenses → toast + refetch; DataTable (agent, licensee AddressChip, type Badge, scope, issued/expires, StatusPill, revenue); Issued/Received Tabs (Received → EmptyState).
- `/dashboard/settings` (`settings-view.tsx`) — Profile (name/bio/email + Save toast), 5 notification Toggles (each toasts), Linked wallets (Identicon, primary badge, Disconnect via wallet store), Sessions (provider/chain + active pulse), Preferences (default chain Select → setChain + toast, currency), Danger zone (Deactivate → confirm modal → "deactivation requested — demo" toast).

### Admin (7 routes + shared shell)
- `src/app/admin/layout.tsx` + `src/components/admin/shell.tsx` — own sticky top bar (h-16): "SOVEREIGN / ADMIN" wordmark, gold ADMIN badge, "← Back to platform" link; left sidebar nav (Overview/Users/Marketplace/Contracts/Integrations/Audit log/Operations); pt-6, grid `lg:grid-cols-[240px_1fr]`; site navbar auto-hides on /admin (verified in navbar.tsx).
- `/admin` (`overview.tsx`) — stat row (active wallets 1,284 / 24h volume / active listings via live /api/marketplace/listings / deployment success 99.2% / tx failure 0.4%); system health grid (5 services, one "warn" — sync workers; StatusPill + latency + uptime + Sparkline); moderation queue (3 reports, Review → toast + local state); platform alerts panel; audit-integrity panel.
- `/admin/users` (`users-view.tsx`) — users from `seedCreators()` + 4 invented; search + All/Verified/Pending/Flagged chips; agent counts computed live from /api/agents; DataTable (Identicon+address+name, role, agents, volume, joined, status, actions); Verify → toast + local toggle; Suspend → confirm modal → toast + suspended state.
- `/admin/marketplace` (`marketplace-view.tsx`) — stats (24h volume, active listings, avg sale, fee revenue); live listings DataTable (agent, seller AddressChip, type, price, status, created; Cancel → confirm modal → toast + local removal; Flag → toast); volume Sparkline; fee config panel (2.5% + Edit modal with Slider 0–5% → "queued" chain toast).
- `/admin/contracts` (`contracts-view.tsx`) — 7 cards from CONTRACTS (name, mono address + copy button, standard Badge, ChainBadge Ethereum, Verified ShieldCheck, invented deploy dates); View on scan → /scan; Pause minting (identity only, danger confirm modal → paused badge + toast, resumable); 6-step deployment pipeline checklist (5 ✓ + Mainnet LIVE).
- `/admin/integrations` (`integrations-view.tsx`) — platforms table from /api/platforms (adapter StatusPill, formats, latency, last sync, deployments); Connect/Disconnect toggle → toast; Test webhook → 1.5s spinner → success toast; API keys panel (sk_live_••••abc123, sk_test_••••9f2d1a) with show/hide, copy, Rotate → new suffix + toast.
- `/admin/audit` (`audit-view.tsx`) — 15 synthesized entries; category chips (Security/Contracts/Marketplace/Users/System) + range Select (24h/7d/30d/all); DataTable (actor, action, target, domain, when, severity Badge); Export → toast. Relative time labels are pure functions (no Date.now during render).
- `/admin/operations` (`operations-view.tsx`) — services grid (indexer lag 3 blocks, queue depth 14, error rate 0.4%) + RPC provider health bars; background jobs DataTable (one failed with Retry → spinner → recovered toast); 5 feature-flag Toggles (each toasts); error monitoring (3 errors + red 24h Sparkline).

### Docs
- `/docs` (`docs-view.tsx`) — sticky left TOC with anchor links + IntersectionObserver scroll-spy + smooth scrollIntoView; 8 sections (Overview, Quickstart with links to /create, /marketplace, /metaverse/deployments, /dashboard/licenses; Architecture — 6 layers; API Reference — endpoint tables for the REAL routes incl. fetch example code block; Smart Contracts — suite table from CONTRACTS + `interface MetaverseAdapter` TypeScript block; Metaverse Adapters — live platform table from /api/platforms; Licensing — LICENSE_TYPES table + ERC-2981 note; Security — checklist). Code blocks styled per spec.

## Shared infra (own files only)
- `src/components/dashboard/data.ts` — `useApi` client fetch hook (promise-chain in effect so setState only fires in async continuations — satisfies react-hooks/set-state-in-effect) + `series()` deterministic sparkline generator.

## Patterns & constraints honored
- Every page = thin server `page.tsx` (with `export const metadata`) rendering a client component that fetches APIs on mount with Skeletons — no server cacheComponents issues.
- No useSearchParams; no edits to shared files; all links point to real routes; no emojis/TODO/lorem.
- Wallet demo fallback: `address ?? DEMO_ADDRESS`.
- Fixed two Next.js cacheComponents prerender errors ("unstable value Date.now() in a Client Component") on /admin/audit and /admin/operations by replacing render-time timeAgo/Date usage with pure precomputed relative labels.

## Verification
- All 15 routes curl 200 (dashboard x7, admin x7, /docs) — final sweep clean, zero new errors in dev.log.
- `eslint` over all new files: 0 errors, 0 warnings.
