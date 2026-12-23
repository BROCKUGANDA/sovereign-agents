# Task A — Public Discovery Area (work record)

Agent: discovery builder (Task A)
Scope: /explore, /agents, /agents/[agentId], /creators/[creatorId], /collections, /collections/[collectionId]
Status: COMPLETE — all routes verified 200, lint clean for all files in scope.

## Files created (only these; no shared file was edited)

Pages:
- src/app/explore/page.tsx — discovery hub (stats, tabbed rails, category browse, live feed, new creators)
- src/app/agents/page.tsx — agent index; reads searchParams (q, category) server-side, passes as initial state
- src/app/agents/[agentId]/page.tsx — flagship detail (3D specimen viewer, radar + trait bars, capability
  matrix, identity plate, signal stats, action bar, mint record, deep-record tabs)
- src/app/agents/[agentId]/not-found.tsx — themed 404
- src/app/creators/[creatorId]/page.tsx — creator profile (hero, 5 stats, agents grid, collections, activity)
- src/app/creators/[creatorId]/not-found.tsx — themed 404
- src/app/collections/page.tsx — collections grid (portrait banners, floor/volume/items)
- src/app/collections/[collectionId]/page.tsx — collection detail (banner, stats incl. deterministic 24h
  delta from hashSeed(id), agents grid, activity, royalty distribution panel)

Local components (src/components/discovery/):
- cap-icon.tsx — capability id -> lucide icon map (client module; used by capabilities-grid)
- reveal.tsx — Reveal (whileInView entrance) used across server pages
- agent-rail.tsx — AgentRail: horizontal snap-scroll rail with edge-aware chevron controls
- explore-search.tsx — hero search, routes to /agents?q=…
- discovery-rails.tsx — tabbed rails (Featured / Trending / Recently minted) using ui/tabs
- agents-browser.tsx — full filter deck (search, category, capability, rarity, chain, 5 sorts,
  grid/list toggle, stagger entrance, EmptyState)
- agent-actions.tsx — action bar: favorite (local toggle), share (copy + toast), listing CTA
  (View listing -> /marketplace?listing=<id>), owner tools (List for sale / Transfer / Cancel listing)
  wired to useTx; "list" runTx onSuccess POSTs /api/marketplace/listings with txHash
- agent-tabs.tsx — Provenance / Activity / Deployments / Licensing tabs
- trait-bars.tsx — animated temperament bars (framer-motion widths)
- capabilities-grid.tsx — capability tiles with lucide icons
- follow-button.tsx — optimistic local follow toggle with toast

## Patterns other agents can reuse

- Every page exports `export const instant = false;` — REQUIRED here: the project uses
  cacheComponents:true, so `export const dynamic = "force-dynamic"` is REJECTED at compile time.
  instant=false gives a blocking request-time render and silences prerender bailouts for
  Date.now()/searchParams (same advisory the pre-existing /scan route emits; it is dev-only noise).
- Pages read the in-memory db directly (server components). To know if an agent is listed:
  db.listings.find(l => l.agentId === a.id && l.status === "active").
- Auction display price = topOfferEth ?? priceEth; pass listType="auction" so cards show "top bid".
- Next 16: params/searchParams are Promises — `const { x } = await params`.
- lucide-react is used ONLY inside "use client" files (RSC cannot import it here).

## Transaction wiring (verified against /api/tx dispatcher)

- "list": dispatcher creates the tx ONLY; the actual listing must be created by the client in
  onSuccess via POST /api/marketplace/listings {agentId, type, priceEth, seller, txHash} — done.
- "transfer": dispatcher applies transferAgent server-side; onSuccess only needs router.refresh().
- "cancel-listing": dispatcher applies cancelListing server-side; onSuccess only needs router.refresh().

## API needs discovered (NOT implemented by me — none blocking)

- No GET /api/creators or GET /api/collections endpoints exist; discovery pages use server-side db
  access. If a client component elsewhere needs them, those routes must be added.
- No favorite/follow persistence APIs (favorites count and follows are local UI state by design).
- POST /api/marketplace/listings already accepts an optional txHash — recommend other agents keep
  passing it so provenance links to the receipt.
- /marketplace?listing=<id> is linked from agent detail "View listing"; the marketplace page may
  ignore the param without breaking anything (currently returns 200).

## Verification log (all 200 unless noted)

/explore /agents /agents?category=… /agents?q=… /agents/ag-atlas /agents/ag-nova /agents/ag-rift
/agents/ag-lumen /creators/cr-nyx /creators/cr-zara /collections /collections/col-genesis
/col-aurora /col-wardens /col-lumen -> 200; /agents/bogus /creators/bogus /collections/bogus -> 404
(custom themed pages). `bun run lint` reports zero issues in discovery files.
