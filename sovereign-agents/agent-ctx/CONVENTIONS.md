# Sovereign Agents — Engineering Conventions (v2)

Read this fully before writing any code. The project is at `/home/z/my-project/sovereign-agents`.

## Stack
- Next.js 16 (App Router, Turbopack), React 19, TypeScript strict
- Tailwind CSS v4 (design tokens in `src/app/globals.css` `@theme`)
- framer-motion for animation, lucide-react icons, zustand stores
- NO new npm dependencies. NO changes to package.json.
- Data layer: in-memory singleton `db` (src/lib/db.ts) persisted to `.data/db.json`. Import helpers from `@/lib/db`.

## Design tokens (use these classes — never hardcode colors)
Colors auto-adapt to light/dark theme: `bg-void bg-obsidian bg-panel bg-raised bg-edge text-ink text-muted text-faint border-line text-accent text-cyanx text-violet text-magenta text-gold text-danger`.
Utilities: `.panel` `.panel-hover` `.glass` `.micro` (tiny mono uppercase) `.micro-bright` `.text-spectrum` `.bg-spectrum` `.border-spectrum` `.grid-bg` `.card-scan` `.hide-scrollbar` `.step-dots` `.snap-rail` (mobile carousel) `.scroll-region` `.touch-target` `.pb-tabbar`.
Fonts: `font-display` (Space Grotesk), `font-sans`, `font-mono`.

## Existing UI kit — import from `@/components/ui/...`
- `button.tsx`: `<Button variant="primary|secondary|ghost|outline|danger|gold" size="sm|md|lg" href icon trailing full>`
- `input.tsx`: `<Field label hint error required>`, `<Input>`, `<Textarea>`, `<Select>`, `<Slider label value onChange>`, `<Toggle checked onChange label description>`, `<Chip active onClick>`
- `modal.tsx`: `<Modal open onClose title eyebrow wide>` — accessible (focus trap, aria-modal). Use it for all dialogs.
- `toast.tsx`: `const { toast } = useToast(); toast({ kind: "success|error|info|notify|chain", title, body })` — aria-live.
- `tabs.tsx`: `<Tabs tabs={[{id,label,count}]} initial label>{(activeId) => ...}</Tabs>` — WAI-ARIA keyboard tabs. Also `<Stepper steps current>`.
- `table.tsx`: `<DataTable columns rows empty>` — columns: `{ key, label, className, render }`.
- `skeleton.tsx` (NEW): `<Skeleton className>`, `<SkeletonGrid count>`, `<SkeletonRows count>`, `<SkeletonCard>`
- `breadcrumbs.tsx` (NEW): `<Breadcrumbs items={[{label, href?}]}>`
- `empty-state.tsx` (NEW): `<EmptyState icon title body action>`
- `copy-share.tsx` (NEW): `<CopyButton value label>` and `<ShareButton title text>`
- `rating-stars.tsx` (NEW): `<RatingStars value onChange? size>` interactive radiogroup, `<RatingSummary rating count>`
- `area-chart.tsx` (NEW): `<AreaChart data={[{t, v}]} height color formatValue ariaLabel>` — hover tooltip + keyboard focus.
- `load-more.tsx` (NEW): `<LoadMore onLoad hasMore pending label auto>`
- `agent-card.tsx`: `<AgentCard agent creatorName priceEth listType compact>`, `<CapabilityRadar stats>`, `<Sparkline data width height color>`, `<Timeline events>`, `<ActivityRow event agentName>`
- `badge.tsx`: `<Badge tone dot>`, `<MicroLabel>`, `<StatusPill status>`
- `panel.tsx`, `chain.tsx`, `address.tsx` (EthPrice etc), `portrait.tsx` (AgentPortrait), `time.tsx` (TimeAgo)

## Stores
- `@/stores/wallet`: `useWallet()` (address, chainId, connect/disconnect/setChain), `useBalance()`
- `@/stores/prefs` (NEW — client prefs persisted to localStorage): `usePrefs()` with:
  - `favorites: string[]`, `toggleFavorite(id)`, `isFavorite(id)` — agent ids
  - `watchlist: string[]`, `toggleWatch(id)` — listing ids
  - `compare: string[]`, `toggleCompare(id)`, `clearCompare()` — max 4 agent ids
  - `recentlyViewed: RecentItem[]`, `pushRecent({type,id,name,href})` — RecentItem: `{type:"agent"|"collection"|"creator"|"listing", id, name, href, at}`
  - `recentSearches`, `pushSearch(q)`, `clearSearches()`
  - `exploreView: "grid"|"list"`, `setExploreView(v)`
  - `destinationFavorites: string[]`, `toggleDestination(id)`
  - `theme`, `setTheme(t)`, `cycleTheme()`, `fontScale`, `highContrast`, `motion`, `consent` (a11y/consent prefs — expose UI for these where asked)
- `@/stores/ui`: `useUi()` — `paletteOpen`, `setPaletteOpen(v)`, `shortcutsOpen`
- `@/stores/draft`: forge wizard draft (see file)

## Data layer v2 (src/lib/db.ts) — helpers for new entities
`getReviews(agentId?)`, `addReview({agentId,author,rating,title,body})`, `markReviewHelpful(id)`,
`getQuestions(agentId?, answered?)`, `addQuestion({agentId,author,body})`, `answerQuestion(id, answer, answeredBy?)`,
`getVersions(agentId)`, `getPriceHistory(listingId)` → `PricePoint[] {t, priceEth}`, `recordPricePoint(listingId, priceEth)`,
`getOffers(listingId?, status?)`, `makeOffer({listingId,from,amountEth,message?,expiresInDays?})`, `resolveOffer(id, "accept"|"decline"|"cancel")`,
`getApiKeys()`, `createApiKey(label, scopes)`, `revokeApiKey(id)`,
`getFeatureFlags()`, `setFeatureFlag(key, {enabled?, rollout?})`,
`getModeration(status?)`, `resolveModeration(id, "approved"|"rejected")`, `reportItem({kind,refId,refLabel,reason,detail,reporter})`,
`getAnnouncements(activeOnly?)`, `addAnnouncement({title,body,kind,cta?})`, `setAnnouncementActive(id, active)`,
`getPromptTemplates()`, `platformStats()`, `getActivity(limit, agentId?)`, `addActivity(...)`, `addNotification(...)`, `createTx(input)`, `uid(prefix)`.
Types: see `src/lib/types.ts` (Review, Question, VersionEntry, PricePoint, ApiKey, FeatureFlag, ModerationItem, Announcement, PromptTemplate).

## New API endpoints (already built — consume them, don't rebuild)
- `GET /api/search?q=` — grouped fuzzy results
- `GET /api/health`, `GET /api/metrics`, `GET /api/openapi`
- `GET /api/reviews?agentId=`, `POST /api/reviews {agentId,rating,title,body,author}`, `PATCH /api/reviews {id}` (helpful)
- `GET /api/questions?agentId=&answered=`, `POST {agentId,body,author}`, `PATCH {id,answer}`
- `GET /api/offers?listingId=&status=`, `POST {listingId,from,amountEth,message,expiresInDays}`, `PATCH {id,action}`
- `GET /api/watchlist?ids=ls-1,ls-2` — hydrates watched listings with agent data
- `GET /api/apikeys`, `POST {label,scopes}`, `DELETE {id}`
- `GET /api/feature-flags`, `PATCH {key,enabled,rollout}`
- `GET /api/moderation?status=`, `PATCH {id,action:"approved"|"rejected"}`
- `GET /api/announcements?all=1`, `POST {title,body,kind,ctaLabel,ctaHref}`, `PATCH {id,active}`
- `GET /api/export?type=activity|audit|licenses|earnings` — CSV download
Client pattern for mutations:
```ts
const res = await fetch("/api/xxx", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({...}) });
if (!res.ok) { const p = await res.json().catch(() => ({})); toast({ kind: "error", title: p.title ?? "Request failed" }); return; }
const { ...data } = await res.json();
```

## Accessibility (WCAG 2.1 AA) — MANDATORY in every component you write
- Icon-only buttons: `aria-label`. Images/decorative: `alt` or `aria-hidden`.
- Use `<Modal>` for dialogs (already traps focus). Escape closes.
- Forms: wrap in `<Field label ...>`; show validation errors as text with `role="alert"`; disable submit while pending.
- Interactive non-button elements: use real `<button>`/`<a>`. Cards that link: single `<a>` wrapper.
- Loading states: skeletons (`Skeleton*`) or `aria-busy="true"`; async completions announced via toast (aria-live).
- Data tables on mobile: wrap in `<div className="scroll-region" tabIndex={0} role="region" aria-label="...">`.
- Every `<h1>` per page, headings in order, section `aria-label`s on landmark navs.
- Respect `prefers-reduced-motion` (global CSS handles it) — avoid JS animations that ignore it.

## Mobile / tablet — MANDATORY
- Bottom tab bar exists on mobile (60px + safe area). Add `pb-tabbar` to page bottoms if content is docked.
- Grids: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4` patterns.
- Touch targets ≥ 44px: `touch-target` class on small buttons.
- Horizontal carousels: `.snap-rail` class.
- Never rely on hover alone for information or actions — provide tap/focus equivalents.

## Theme rules
Never hardcode hex colors in components — use token classes (bg-panel, text-ink, ...). Inline SVG chart colors: use `var(--color-accent)` etc. or accept a color prop with a token default. Gradients: use `.bg-spectrum`/`.border-spectrum`/`.text-spectrum`.
Avoid `bg-obsidian/70`-style raw rgba panels where `glass`/`panel` work — they adapt to light theme.

## Server pages pattern
Route pages under `src/app/**/page.tsx` are server components: fetch from `@/lib/db` helpers directly (NOT via fetch() to own API), pass data to client components. `"use client"` components live in `src/components/**`.
Dynamic params: `{ params }: { params: Promise<{ id: string }> }` then `const { id } = await params;` (Next 16 async params).
`notFound()` for missing entities. Metadata: `export const metadata = { title: "..." }` per page where you create new pages.

## Quality bar
- TypeScript strict-clean. Verify with: `cd /home/z/my-project/sovereign-agents && ./node_modules/.bin/tsc --noEmit`
- Visual quality matches the existing "living constellation" dark-first aesthetic (glassy panels, micro labels, spectrum accents).
- Every feature must be genuinely interactive and wired to real data (db or API). No dead buttons.
- Do NOT edit files outside your assigned list. Do NOT edit globals.css, layout.tsx, navbar.tsx, footer.tsx, providers.tsx, middleware.ts, next.config.ts, anything in src/lib/* or src/stores/* or src/components/ui/* or src/components/global/*.
