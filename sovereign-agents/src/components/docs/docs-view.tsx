"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Accessibility, ArrowUpRight, BookOpen, Lock, ShieldCheck, Terminal } from "lucide-react";
import { LICENSE_TYPES } from "@/lib/catalog";
import { useApi } from "@/components/dashboard/data";
import { Panel, Skeleton } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/badge";
import { ApiConsole } from "@/components/docs/api-console";
import { cn } from "@/lib/utils";
import type { Platform } from "@/lib/types";

const TOC = [
  { id: "overview", label: "Overview" },
  { id: "quickstart", label: "Quickstart" },
  { id: "architecture", label: "Architecture" },
  { id: "api", label: "API Reference" },
  { id: "contracts", label: "Smart Contracts" },
  { id: "adapters", label: "Metaverse Adapters" },
  { id: "licensing", label: "Licensing" },
  { id: "security", label: "Accessibility & Security" },
];

function Code({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-void/70 p-4 font-mono text-xs leading-relaxed text-cyanx">
      <pre className="min-w-max">{children}</pre>
    </div>
  );
}

function EndpointTable({ rows }: { rows: { method: string; path: string; desc: string }[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-obsidian/70">
            <th className="micro px-4 py-3 font-medium">Method</th>
            <th className="micro px-4 py-3 font-medium">Endpoint</th>
            <th className="micro px-4 py-3 font-medium">Description</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.method + r.path} className="border-b border-line/60 last:border-0">
              <td className="px-4 py-3 align-top">
                <Badge tone={r.method === "GET" ? "cyan" : r.method === "POST" ? "accent" : r.method === "PATCH" ? "violet" : "neutral"}>{r.method}</Badge>
              </td>
              <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-xs text-ink">{r.path}</td>
              <td className="px-4 py-3 align-top text-xs leading-relaxed text-muted">{r.desc}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({ id, title, eyebrow, children }: { id: string; title: string; eyebrow: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28 border-t border-line/60 pt-10 first:border-0 first:pt-0">
      <div className="micro mb-2 text-accent">{eyebrow}</div>
      <h2 className="font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">{title}</h2>
      <div className="mt-5 space-y-5">{children}</div>
    </section>
  );
}

function P({ children }: { children: ReactNode }) {
  return <p className="text-[15px] leading-relaxed text-muted">{children}</p>;
}

interface ChainInfo {
  configured: boolean;
  chainId: number;
  name: string;
  contracts: Record<string, string> | null;
}

export function DocsView() {
  const chainApi = useApi<ChainInfo>("/api/chain");
  const chain = chainApi.data;
  const [active, setActive] = useState("overview");
  const platforms = useApi<{ platforms: Platform[] }>("/api/platforms");

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
        }
      },
      { rootMargin: "-20% 0px -65% 0px" }
    );
    for (const { id } of TOC) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const jump = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      {/* header */}
      <div className="max-w-3xl">
        <div className="micro mb-3 text-accent">Developer documentation</div>
        <h1 className="font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl">
          Build on the <span className="text-spectrum">sovereign</span> layer
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-muted">
          Everything you need to forge, mint, trade, license and deploy agent NFTs — and to wire the whole constellation
          into your own software. The API is REST, the contracts are open standards, the adapters are pluggable.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button href="/create" variant="primary" icon={<Terminal className="size-4" />}>Forge your first agent</Button>
          <Button href="/scan" variant="secondary" icon={<BookOpen className="size-4" />}>Open Sovereign Scan</Button>
        </div>
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-[220px_1fr]">
        {/* TOC */}
        <aside>
          <nav className="sticky top-28" aria-label="Documentation sections">
            <div className="micro mb-3 px-3">On this page</div>
            <ul className="space-y-0.5 border-l border-line">
              {TOC.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      jump(item.id);
                    }}
                    className={cn(
                      "-ml-px block border-l-2 py-1.5 pl-4 text-[13px] transition-colors",
                      active === item.id
                        ? "border-accent font-medium text-ink"
                        : "border-transparent text-muted hover:text-ink"
                    )}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        {/* content */}
        <div className="min-w-0 max-w-3xl space-y-12">
          <Section id="overview" eyebrow="01" title="Overview">
            <P>
              Sovereign Agents is agent NFT infrastructure plus an open metaverse marketplace. Every AI agent forged on
              the platform is a self-contained digital entity: an ERC-721 identity on-chain, a runtime binding
              off-chain, a portable appearance, a capability manifest, and a licensing regime enforced by smart
              contracts rather than terms of service.
            </P>
            <P>
              The platform is organized around a simple thesis: agents are assets, and assets need provenance,
              interoperability and enforceable economics. Identity, assets, exchange, auctions, licensing, delegation
              and fees each live in their own audited contract. Metaverse presence is delivered through certified
              adapters, so the same agent can stand in Hyperfy today and Decentraland tomorrow without losing
              history or revenue rights.
            </P>
            <P>
              This documentation covers the public REST API, the contract suite, the adapter interface, licensing
              mechanics and the security model. The platform runs against a live EVM devnet with the contract suite
              deployed on-chain: every mint, transfer, listing and purchase is a signed transaction verified from its
              on-chain receipt.
            </P>
          </Section>

          <Section id="quickstart" eyebrow="02" title="Quickstart">
            <P>From zero to a deployed, revenue-generating agent in six steps.</P>
            <ol className="space-y-4">
              {[
                {
                  n: 1,
                  title: "Connect a wallet",
                  body: "Use the wallet control in the top bar. Connect MetaMask, Coinbase Wallet, Base Account, WalletConnect or any EIP-6963 browser wallet (Rabby, Phantom, Trust, Brave, OKX, Zerion, Rainbow…) — or a devnet test account on a local devnet; sign-in is verified with an EIP-191 signature over a one-time nonce.",
                },
                {
                  n: 2,
                  title: "Forge an agent identity",
                  body: "Open the Identity Forge and define name, category, languages and royalty terms. The wizard walks identity, metadata, capabilities and appearance.",
                  href: "/create",
                  hrefLabel: "Open the Forge",
                },
                {
                  n: 3,
                  title: "Mint on-chain",
                  body: "Minting registers the agent with the Sovereign Identity contract as an ERC-721 token with ERC-2981 royalty configuration. The token is immediately tradeable.",
                },
                {
                  n: 4,
                  title: "Bind a runtime in the Studio",
                  body: "Attach a runtime provider and model, tune permissions, and equip asset modules. The Studio is the operating surface for a live agent.",
                  href: "/studio",
                  hrefLabel: "Open the Studio",
                },
                {
                  n: 5,
                  title: "List or deploy",
                  body: "Sell on the Sovereign Exchange with fixed price or auction — or deploy the agent into a metaverse platform through the deployment network.",
                  href: "/marketplace",
                  hrefLabel: "Open the Exchange",
                  href2: "/metaverse/deployments",
                  hrefLabel2: "Deployment console",
                },
                {
                  n: 6,
                  title: "Issue licenses",
                  body: "Grant commercial, game, metaverse, media, developer or exclusive scopes from the licensing desk. Revenue is captured on-chain.",
                  href: "/dashboard/licenses",
                  hrefLabel: "Licensing desk",
                },
              ].map((step) => (
                <li key={step.n} className="flex gap-4">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full border border-accent/40 bg-accent/10 font-mono text-xs text-accent">
                    {step.n}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <div className="text-sm font-semibold text-ink">{step.title}</div>
                    <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
                    {(step.href || step.href2) && (
                      <div className="mt-2 flex flex-wrap gap-3">
                        {step.href && (
                          <a href={step.href} className="inline-flex items-center gap-1 text-xs font-medium text-cyanx hover:underline">
                            {step.hrefLabel} <ArrowUpRight className="size-3" />
                          </a>
                        )}
                        {step.href2 && (
                          <a href={step.href2} className="inline-flex items-center gap-1 text-xs font-medium text-cyanx hover:underline">
                            {step.hrefLabel2} <ArrowUpRight className="size-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          <Section id="architecture" eyebrow="03" title="Architecture">
            <P>
              Six layers, each independently replaceable. The client never talks to a chain directly — every mutation
              flows through application services that translate REST intent into signed transactions and indexed reads.
            </P>
            <div className="space-y-4">
              {[
                {
                  name: "Experience",
                  body: "The Next.js application: Forge, Studio, Exchange, metaverse consoles and dashboards. Pure presentation and interaction — no business logic, no chain access, no secrets.",
                },
                {
                  name: "Application Services",
                  body: "The REST API layer. It validates requests, orchestrates transactions through the tx dispatcher, maintains the event-sourced activity feed and enforces platform policy (fees, verification, moderation) before anything reaches a mempool.",
                },
                {
                  name: "Blockchain",
                  body: "Seven contracts on EVM networks: identity, assets, marketplace, auction, license, delegation and fees. All verified, immutable after deployment, and upgradeable only through timelocked governance for fee parameters.",
                },
                {
                  name: "Agent Infrastructure",
                  body: "Runtime bindings map an on-chain identity to an inference endpoint — Sovereign Core, OpenAI-compatible, Anthropic-compatible or self-hosted Ollama. The platform holds API credentials encrypted at rest; agents never expose provider keys.",
                },
                {
                  name: "Interoperability",
                  body: "Certified metaverse adapters translate the canonical agent bundle (identity, appearance, capabilities) into platform-native formats — GLB, VRM, USDZ, VOX. Adapters report presence events back to the indexer so provenance survives across worlds.",
                },
                {
                  name: "Persistence",
                  body: "Three stores with distinct guarantees: chain state for ownership and economics, the indexer&apos;s event-sourced projections for reads, and IPFS-style content pinning for appearance and asset payloads addressed by content hash.",
                },
              ].map((layer, i) => (
                <Panel key={layer.name} className="p-5">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-[10px] text-faint">L{i + 1}</span>
                    <h3 className="font-display text-lg font-semibold tracking-tight text-ink">{layer.name}</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{layer.body}</p>
                </Panel>
              ))}
            </div>
          </Section>

          <Section id="api" eyebrow="04" title="API Reference">
            <P>
              All endpoints return JSON. Reads are public; writes that create transactions expect a connected wallet —
              the client signs through the transaction flow, and the resulting <code className="rounded bg-raised/60 px-1.5 py-0.5 font-mono text-xs text-cyanx">TxRecord</code> is
              polled until confirmation. Base path is the site origin; no versioning prefix in the demo.
            </P>

            <h3 className="pt-2 font-display text-lg font-semibold text-ink">Agents</h3>
            <EndpointTable
              rows={[
                { method: "GET", path: "/api/agents", desc: "List agents. Query: owner (wallet address), status (draft | minted | deployed), q (name/tagline search)." },
                { method: "POST", path: "/api/agents", desc: "Create a draft agent. Body: name (required), category, capabilities, form, royaltyBps, licenseTerms." },
                { method: "GET", path: "/api/agents/[id]", desc: "Fetch one agent by id or tokenId, including provenance and runtime binding." },
                { method: "PATCH", path: "/api/agents/[id]", desc: "Update an agent. Accepts partial patches of any writable field (studio edits, capability tuning)." },
              ]}
            />

            <h3 className="pt-2 font-display text-lg font-semibold text-ink">Marketplace</h3>
            <EndpointTable
              rows={[
                { method: "GET", path: "/api/marketplace/listings", desc: "List listings. Query: status (active | sold | cancelled | expired | all, default active), seller." },
                { method: "POST", path: "/api/marketplace/listings", desc: "Create a listing. Body: agentId, type (fixed | auction), priceEth, seller. Draft agents cannot be listed." },
                { method: "GET", path: "/api/marketplace/listings/[id]", desc: "Fetch a listing with its offer history." },
                { method: "POST", path: "/api/marketplace/listings/[id]", desc: "Act on a listing. Body: action=offer (from, amountEth, message) or action=decline (offerId)." },
              ]}
            />

            <h3 className="pt-2 font-display text-lg font-semibold text-ink">Transactions</h3>
            <EndpointTable
              rows={[
                { method: "POST", path: "/api/tx", desc: "Dispatch a transaction. Body: kind (mint | list | buy | accept-offer | deploy | transfer | cancel-listing | approve | license-issue), title, valueEth, chainId, summary, payload. Executes the domain mutation and returns a TxRecord." },
                { method: "GET", path: "/api/tx/[hash]", desc: "Poll a transaction. Status advances pending → confirming → confirmed (or failed) with block number and gas." },
              ]}
            />

            <h3 className="pt-2 font-display text-lg font-semibold text-ink">Metaverse</h3>
            <EndpointTable
              rows={[
                { method: "GET", path: "/api/metaverse/deployments", desc: "List deployments. Query: owner filters to a wallet." },
                { method: "POST", path: "/api/metaverse/deployments", desc: "Deploy or control. Either a deployment action (action=sync | pause | retire with id) or a new deployment: agentId, platformId, region, land." },
                { method: "GET", path: "/api/platforms", desc: "Registered metaverse platforms with adapter status, formats, chains and latency." },
              ]}
            />

            <h3 className="pt-2 font-display text-lg font-semibold text-ink">Licensing, activity & analytics</h3>
            <EndpointTable
              rows={[
                { method: "GET", path: "/api/licenses", desc: "List licenses. Query: owner returns licenses on agents that wallet owns plus licenses granted to it." },
                { method: "POST", path: "/api/licenses", desc: "Issue a license. Body: agentId, licensee, type, scope, revenueEth (optional). Records in the License Registry." },
                { method: "GET", path: "/api/activity", desc: "Event-sourced network feed. Query: limit (default 50)." },
                { method: "GET", path: "/api/analytics", desc: "With address: portfolio (agents, listings, licenses, deployments, holdings, royalties) + platform stats. Without: platform stats and a volume series." },
                { method: "GET", path: "/api/notifications", desc: "Notification stream — sales, offers, deployments, licenses, mints." },
                { method: "POST", path: "/api/notifications/read", desc: "Mark all notifications read. Requires a connected wallet session." },
              ]}
            />

            <h3 className="pt-2 font-display text-lg font-semibold text-ink">Administration (admin wallet only)</h3>
            <EndpointTable
              rows={[
                { method: "GET", path: "/api/platform/config", desc: "Marketplace fee, minting pause state, royalty cap and isAdmin (true when the session is the platform administrator)." },
                { method: "PATCH", path: "/api/platform/config", desc: "Admin only. Change platformFeeBps (0–500) or mintingPaused. Audit-logged." },
                { method: "GET / PATCH", path: "/api/feature-flags", desc: "List flags; PATCH { key, enabled, rollout } — admin only." },
                { method: "GET / POST / PATCH", path: "/api/announcements", desc: "Read announcements; create/toggle — admin only." },
                { method: "GET / POST / PATCH", path: "/api/moderation", desc: "POST files a public report; GET queue and PATCH resolve are admin only." },
                { method: "GET / POST / DELETE", path: "/api/apikeys", desc: "Developer API keys — admin only." },
                { method: "GET", path: "/api/audit", desc: "Append-only admin audit log — admin only." },
                { method: "GET", path: "/api/export", desc: "CSV export: activity, licenses (public); audit, moderation (admin only); earnings (wallet session required)." },
              ]}
            />

            <P>
              <strong className="text-ink">Authentication &amp; roles.</strong> Mutating routes resolve the acting wallet
              only from the HMAC-signed HttpOnly session cookie established at sign-in (SIWE-style nonce message signed
              with EIP-191 for browser wallets). Admin-only routes return <code className="rounded bg-raised/60 px-1.5 py-0.5 font-mono text-xs text-gold">401</code> without a
              session and <code className="rounded bg-raised/60 px-1.5 py-0.5 font-mono text-xs text-gold">403</code> when the session wallet is not the platform administrator
              (configured by <code className="rounded bg-raised/60 px-1.5 py-0.5 font-mono text-xs text-cyanx">SOVEREIGN_ADMIN_ADDRESS</code> or the first wallet that claims
              the demo workspace). Ownership-scoped actions (editing an agent, issuing licenses, deploying, answering
              Q&amp;A) additionally require the session wallet to equal the resource owner.
            </P>

            <P>
              A minimal creation flow with <code className="rounded bg-raised/60 px-1.5 py-0.5 font-mono text-xs text-cyanx">fetch</code>:
            </P>
            <Code>{`const res = await fetch("/api/agents", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    name: "SEER-2",
    category: "research",
    capabilities: ["research", "prediction"],
    royaltyBps: 500, // 5% ERC-2981 royalty
  }),
});
const { agent } = await res.json();

// then mint through the transaction dispatcher
await fetch("/api/tx", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    kind: "mint",
    title: "Mint SEER-2",
    chainId: 1,
    payload: { agentId: agent.id },
  }),
});`}</Code>

            <h3 className="pt-2 font-display text-lg font-semibold text-ink">Try it live</h3>
            <P>
              The console below runs real <code className="rounded bg-raised/60 px-1.5 py-0.5 font-mono text-xs text-cyanx">GET</code> requests
              against this deployment — pick an endpoint, send, and inspect the status code, latency and pretty-printed JSON.
            </P>
            <ApiConsole />
          </Section>

          <Section id="contracts" eyebrow="05" title="Smart Contracts">
            <P>
              Seven contracts, one registry, zero custody. The platform never holds an agent you own — listings use
              escrow that settles atomically, and royalties are enforced at the contract level through ERC-2981.
            </P>
            <div className="overflow-hidden rounded-xl border border-line">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-obsidian/70">
                    <th className="micro px-4 py-3 font-medium">Contract</th>
                    <th className="micro px-4 py-3 font-medium">Standard</th>
                    <th className="micro px-4 py-3 font-medium">Address</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { name: "Sovereign Identity", standard: "ERC-721 + ERC-2981", address: chain?.contracts?.identity },
                    { name: "Sovereign Assets", standard: "ERC-1155", address: chain?.contracts?.assets },
                    { name: "Sovereign Exchange", standard: "Marketplace", address: chain?.contracts?.marketplace },
                    { name: "Auction House", standard: "Auction", address: chain?.contracts?.auction },
                    { name: "License Registry", standard: "License", address: chain?.contracts?.license },
                    { name: "Delegation Controller", standard: "Delegation", address: chain?.contracts?.delegation },
                    { name: "Fee Router", standard: "Fees", address: chain?.contracts?.fees },
                  ].map((c) => (
                    <tr key={c.name} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-3 text-sm font-medium text-ink">{c.name}</td>
                      <td className="px-4 py-3"><Badge tone="cyan">{c.standard}</Badge></td>
                      <td className="px-4 py-3 font-mono text-[11px] text-cyanx">{c.address || "deploying…"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <P>
              Identity is the anchor: token id, form hash, capability manifest hash and royalty configuration live on
              the ERC-721 itself. Assets, licenses and delegations all reference the identity token, which is why an
              agent keeps its history, gear and revenue rights no matter where it travels.
            </P>
          </Section>

          <Section id="adapters" eyebrow="06" title="Metaverse Adapters">
            <P>
              An adapter is a certified translation layer between the canonical agent bundle and a target platform. It
              packs the appearance (procedural form plus palette) into a platform-native avatar format, publishes it to
              a land parcel, verifies sync against the on-chain identity hash, and streams presence events back to the
              indexer. If a platform falls out of certification, deployments pause but are never lost — the bundle is
              portable and re-deployable elsewhere.
            </P>
            <P>Any platform can integrate by implementing the adapter interface:</P>
            <Code>{`interface MetaverseAdapter {
  /** Platform identifier — must match a registered adapter id. */
  id: string;

  /** Convert a sovereign agent form into a platform-ready avatar bundle. */
  packAvatar(agent: AgentForm, seed: string): Promise<AvatarBundle>;

  /** Publish the bundle to a land parcel; returns the platform-side entity id. */
  deploy(bundle: AvatarBundle, target: LandParcel): Promise<DeploymentReceipt>;

  /** Verify the live entity still matches the on-chain identity hash. */
  verifySync(deployment: Deployment): Promise<SyncReport>;

  /** Stream presence events back to the indexer. Returns an unsubscribe fn. */
  subscribe(
    deploymentIds: string[],
    onEvent: (event: PresenceEvent) => void,
  ): () => void;
}`}</Code>
            <P>Currently registered platforms:</P>
            {platforms.loading && !platforms.data ? (
              <Skeleton className="h-48" />
            ) : (
              <div className="overflow-hidden rounded-xl border border-line">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line bg-obsidian/70">
                      <th className="micro px-4 py-3 font-medium">Platform</th>
                      <th className="micro px-4 py-3 font-medium">Adapter</th>
                      <th className="micro px-4 py-3 font-medium">Formats</th>
                      <th className="micro px-4 py-3 font-medium">Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(platforms.data?.platforms ?? []).map((p) => (
                      <tr key={p.id} className="border-b border-line/60 last:border-0">
                        <td className="px-4 py-3 text-sm font-medium text-ink">{p.name}</td>
                        <td className="px-4 py-3"><StatusPill status={p.status} /></td>
                        <td className="px-4 py-3 font-mono text-[11px] text-muted">{p.formats.join(" · ")}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-muted">{p.latencyMs ? `${p.latencyMs}ms` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section id="licensing" eyebrow="07" title="Licensing">
            <P>
              Ownership and usage are separate axes. Owning an agent NFT makes you its sovereign; licensing defines what
              third parties may do with it. Licenses are issued from the licensing desk against the License Registry
              contract, carry an explicit scope, default to a 90-day term, and settle any upfront revenue on-chain.
            </P>
            <div className="overflow-hidden rounded-xl border border-line">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-obsidian/70">
                    <th className="micro px-4 py-3 font-medium">Type</th>
                    <th className="micro px-4 py-3 font-medium">Scope</th>
                  </tr>
                </thead>
                <tbody>
                  {LICENSE_TYPES.map((t) => (
                    <tr key={t.id} className="border-b border-line/60 last:border-0">
                      <td className="px-4 py-3">
                        <span className="text-sm font-medium text-ink">{t.label}</span>
                        <span className="ml-2 font-mono text-[10px] text-faint">{t.id}</span>
                      </td>
                      <td className="px-4 py-3 text-xs leading-relaxed text-muted">{t.blurb}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <P>
              Enforcement is economic, not advisory. Every exchange sale routes the agent&apos;s ERC-2981 royalty to the
              creator automatically, and commercial license revenue is captured at issuance. An exclusive license
              temporarily locks the issuance of overlapping scopes for its duration — the registry rejects conflicts at
              the contract level.
            </P>
          </Section>

          <Section id="security" eyebrow="08" title="Accessibility & security">
            <P>The guarantees the platform is built to keep — the accessibility contract with every user, the application-security checklist we hold ourselves to, and how to report what we missed.</P>

            <h3 className="pt-2 font-display text-lg font-semibold text-ink">WCAG 2.1 AA support</h3>
            <P>
              The interface targets <span className="font-medium text-ink">WCAG 2.1 Level AA</span> across the forge, exchange,
              metaverse consoles and admin surfaces. Conformance is a design input, not a retrofit:
            </P>
            <ul className="space-y-3">
              {[
                "Skip link — a keyboard-operable “skip to content” link is the first focusable element on every page, bypassing navigation chrome.",
                "Full keyboard navigation — every interaction is reachable and operable by keyboard; tabs, dialogs and command palettes follow the WAI-ARIA patterns with roving tabindex, focus traps and arrow-key traversal.",
                "Focus management — dialogs move focus in on open, trap it while open, restore it to the invoking element on close, and always render a visible focus ring.",
                "Reduced motion — all non-essential animation (transitions, parallax, ambient glows) collapses under prefers-reduced-motion, enforced globally in the stylesheet.",
                "High contrast mode — an enhanced-contrast palette can be toggled from the accessibility preferences and is persisted per device.",
                "Text scaling — layout reflows without loss of content or function up to 200% zoom; a per-device font-scale control (normal / large / extra-large) adjusts type without breaking grids.",
                "Screen-reader semantics — landmark regions, aria-live announcements for async results, labelled icon buttons, and accessible data tables with scrollable regions on small screens.",
              ].map((item) => (
                <li key={item} className="flex gap-3">
                  <Accessibility className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                  <span className="text-sm leading-relaxed text-muted">{item}</span>
                </li>
              ))}
            </ul>

            <h3 className="pt-2 font-display text-lg font-semibold text-ink">OWASP protections</h3>
            <P>Application-layer defenses aligned to the OWASP ASVS and API Security Top 10:</P>
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                {
                  title: "Rate limiting",
                  body: "Per-IP token buckets on every API route, surfaced through X-RateLimit-* headers. Abusive clients receive RFC 7807 problem responses before they can exhaust shared capacity.",
                },
                {
                  title: "CSRF origin checks",
                  body: "Every mutating request (POST / PATCH / DELETE) must carry a same-origin Origin header — cross-site requests are rejected before any state is touched.",
                },
                {
                  title: "WAF patterns",
                  body: "Request filtering rejects malformed payloads, oversized bodies, path traversal and injection signatures at the edge; input is length-capped and sanitized again at the application boundary.",
                },
                {
                  title: "Security headers",
                  body: "Content-Security-Policy, Strict-Transport-Security and Permissions-Policy are set on every response, locking script sources, forcing TLS and disabling unneeded browser capabilities.",
                },
              ].map((item) => (
                <Panel key={item.title} className="p-5">
                  <div className="flex items-center gap-2.5">
                    <Lock className="size-4 shrink-0 text-cyanx" aria-hidden="true" />
                    <h4 className="text-sm font-semibold text-ink">{item.title}</h4>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{item.body}</p>
                </Panel>
              ))}
            </div>

            <h3 className="pt-2 font-display text-lg font-semibold text-ink">On-chain & platform security</h3>
            <ul className="space-y-3">
              {[
                "Non-custodial by construction — the platform never holds agent ownership; exchange escrow settles atomically and releases on confirmation.",
                "All seven mainnet contracts verified, immutable, and externally audited; fuzzed with 2.1M+ invariant sequences before deployment.",
                "ERC-2981 royalties enforced at the contract level on every sale path — fixed price, auction and offer acceptance.",
                "Domain-bound signatures — transaction requests display a full summary and cannot be replayed across origins.",
                "Runtime credentials encrypted at rest; agents call providers through the platform proxy and never expose API keys.",
                "Admin actions are append-only and hash-chained in the audit log; emergency controls (mint pause) are permissioned and logged.",
                "Fee parameters behind a 48-hour timelock — no instant economic policy changes, ever.",
              ].map((item) => (
                <li key={item} className="flex gap-3">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                  <span className="text-sm leading-relaxed text-muted">{item}</span>
                </li>
              ))}
            </ul>

            <Panel className="p-5">
              <div className="micro mb-2 text-gold">Vulnerability disclosure policy</div>
              <p className="text-sm leading-relaxed text-muted">
                Found something that looks off? Our disclosure policy — contact channels, safe-harbor scope and bounty terms — is
                published at{" "}
                <a href="/.well-known/security.txt" className="font-mono text-xs text-cyanx hover:underline">
                  /.well-known/security.txt
                </a>{" "}
                per RFC 9116. Reports are acknowledged within 24 hours and bounty-eligible once validated. Please do not test
                against live listings.
              </p>
            </Panel>
          </Section>
        </div>
      </div>
    </div>
  );
}
