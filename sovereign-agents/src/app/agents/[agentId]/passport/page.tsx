import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, Clock, Dna, Globe2, Layers, ShieldCheck, Trophy, Wrench } from "lucide-react";
import { db, getAgent, getVersions } from "@/lib/db";
import { agentArenaStats } from "@/lib/arena";
import { leagueForRating } from "@/lib/arena-core";
import { resolveGenesis, getMintLifecycle, getGenesisRecord, getGenesisCompletions, provenanceGaps } from "@/lib/genesis-protocol";
import { publicRuntimeConnection, listRuntimeGrants, getCurrentRuntimeFingerprint } from "@/lib/arena/runtime-registry";
import { currentVerifiedCredentials, verifiedCapabilityIds, verifyCredentialSignature } from "@/lib/arena/verified";
import { identityGlyph } from "@/lib/genesis";
import { capById } from "@/lib/catalog";
import { formatDate } from "@/lib/format";
import { Panel } from "@/components/ui/panel";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { AddressChip } from "@/components/ui/address";
import { ChainBadge } from "@/components/ui/chain";
import { AgentPortrait } from "@/components/ui/portrait";
import { TierBadge, TierEmblem, AttributionNote } from "@/components/genesis/genesis-ui";
import { PassportRecovery } from "@/components/genesis/passport-recovery";
import { ProvenanceCompleter } from "@/components/genesis/provenance-completer";
import { MigrationClaimPanel } from "@/components/genesis/migration-claim-panel";
import { getMigrationClaim } from "@/lib/chain/migrate-v2";
import { agentReputation } from "@/lib/reputation";
import { ReputationCard } from "@/components/reputation/reputation-card";
import type { ArenaCredential } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ agentId: string }> }): Promise<Metadata> {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) return { title: "Agent not found" };
  return { title: `${agent.name} - Agent Passport`, description: `Permanent identity passport for ${agent.name}: genesis origin, capabilities, verified Arena performance, evolution and ownership.` };
}

function Section({ icon, title, children, count }: { icon: React.ReactNode; title: string; children: React.ReactNode; count?: string }) {
  return (
    <Panel className="p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-xl font-semibold tracking-tight text-ink">
          <span className="text-accent" aria-hidden="true">{icon}</span>
          {title}
        </h2>
        {count && <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">{count}</span>}
      </div>
      <div className="mt-5">{children}</div>
    </Panel>
  );
}

export default async function AgentPassportPage({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) notFound();

  const g = resolveGenesis(agent);
  const tier = g.tier;
  const record = g.record;
  const lifecycle = getMintLifecycle(agent.id) ?? null;
  const glyph = identityGlyph(agent.id, tier, 72);
  const creator = db.creators.find((c) => c.id === agent.creatorId);
  const collection = g.source === "official_collection" && record?.collectionId ? db.genesisCollections.find((c) => c.id === record.collectionId) : db.collections.find((c) => c.id === agent.collectionId);
  const template = record?.templateId ? db.genesisTemplates.find((t) => t.id === record.templateId) : undefined;
  const parent = record?.parentAgentId ? db.agents.find((a) => a.id === record.parentAgentId) : undefined;
  const listings = db.listings.filter((l) => l.agentId === agent.id);
  const activeListing = listings.find((l) => l.status === "active") ?? null;
  const deployments = db.deployments.filter((d) => d.agentId === agent.id);
  const licenses = db.licenses.filter((l) => l.agentId === agent.id);
  const versions = getVersions(agent.id);
  const stats = agentArenaStats(agent.id);
  const matches = (db.arenaMatches ?? []).filter((m) => m.agentAId === agent.id || m.agentBId === agent.id).slice(0, 12);
  const credentials = (db.arenaCredentials ?? []).filter((c) => c.agentId === agent.id).slice(0, 12);
  const validCreds = currentVerifiedCredentials(agent.id);
  const validIds = new Set(validCreds.map((c) => c.id));
  const verifiedCaps = verifiedCapabilityIds(agent.id);
  const connection = publicRuntimeConnection(agent.id);
  const currentFp = getCurrentRuntimeFingerprint(agent.id);
  const grants = listRuntimeGrants(agent.id).filter((x) => x.status === "active");
  const transfers = agent.provenance.filter((p) => p.type === "transfer");
  const mints = agent.provenance.filter((p) => p.type === "minted");
  const worldRatings = Object.entries(stats.worldBreakdown);
  const staleCredCount = credentials.filter((c) => c.verified && !validIds.has(c.id)).length;
  const events = (db.genesisEvents ?? []).filter((e) => e.agentId === agent.id).slice(0, 8);
  const gaps = provenanceGaps(agent);
  const completions = getGenesisCompletions(agent.id);
  const sealed = getGenesisRecord(agent.id);
  const migrationClaim = getMigrationClaim(agent.id) ?? null;
  const activeChainV2 = db.chain?.identityVersion === 2;
  const needsMigrationClaim =
    activeChainV2 &&
    agent.status !== "draft" &&
    !!agent.tokenId &&
    !!agent.contract &&
    agent.contract.toLowerCase() !== db.chain!.contracts.identity.toLowerCase() &&
    !migrationClaim; // claimed migration updates agent.contract to V2
  const showMigrationPanel = needsMigrationClaim || (activeChainV2 && migrationClaim?.status === "pending");

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/agents/${agent.id}`} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="size-3.5" /> {agent.name}
        </Link>
        <span className="text-faint">/</span>
        <span className="font-mono text-xs text-faint">passport</span>
        <span className="micro ml-auto !text-[9px] text-faint">id {agent.id} - v{agent.version}</span>
      </div>

      <Panel glow className="relative mt-6 overflow-hidden p-6 md:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(to right, transparent, ${tier.accent}, transparent)` }} aria-hidden="true" />
        <div className="grid gap-6 md:grid-cols-[200px_1fr_auto] md:items-center">
          <div className="relative aspect-square w-full max-w-[200px] overflow-hidden rounded-2xl border border-line bg-void/60">
            <AgentPortrait form={agent.form} seed={agent.id} className="size-full" />
            <div className="absolute left-2 top-2" dangerouslySetInnerHTML={{ __html: glyph }} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <TierBadge tier={tier} />
              <StatusPill status={agent.status} />
              <ChainBadge chainId={agent.chainId} />
              {g.legacy && <Badge tone="outline">legacy genesis</Badge>}
            </div>
            <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl">{agent.name}</h1>
            <p className="mt-2 text-lg text-muted">{agent.tagline}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-faint">
              <span>Creator - <span className="text-muted">{creator?.name ?? agent.creatorId}</span></span>
              <span>Origin - <span className="text-muted">{g.originLabel}</span></span>
              <span>Collection - <span className="text-muted">{collection?.name ?? "-"}</span></span>
              <span>Edition - <span className="text-muted">{record ? `#${record.editionNumber}${record.supplyCap ? ` / ${record.supplyCap}` : " / open"}` : tier.rarityLabel}</span></span>
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 md:items-end">
            <TierEmblem tier={tier} size={56} />
            <Badge tone={agent.status === "draft" ? "neutral" : "accent"}>{agent.status === "draft" ? "Unminted draft" : "Permanent record"}</Badge>
            <Link href={`/genesis/reveal/${agent.id}`} className="text-xs text-accent hover:underline">Genesis reveal</Link>
          </div>
        </div>
      </Panel>

      {showMigrationPanel && (
        <Panel className="mt-6 border-gold/30 p-5" data-legacy-migration={needsMigrationClaim ? "required" : "pending"}>
          <MigrationClaimPanel
            agentId={agent.id}
            agentName={agent.name}
            owner={agent.owner}
            royaltyBps={agent.royaltyBps}
            claimStatus={migrationClaim?.status ?? null}
            legacyTokenId={migrationClaim?.legacyTokenId ?? agent.tokenId}
            newTokenId={migrationClaim?.newTokenId ?? undefined}
          />
        </Panel>
      )}

      {(lifecycle?.state === "RECOVERING" || lifecycle?.state === "FAILED" || lifecycle?.state === "AWAITING_SIGNATURE" || lifecycle?.state === "PENDING" || lifecycle?.state === "SUBMITTED") && (
        <Panel className="mt-6 border-gold/30 p-5" data-mint-lifecycle={lifecycle.state}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <MicroLabel bright>Mint lifecycle</MicroLabel>
              <div className="mt-1 font-display text-lg font-semibold text-ink">{lifecycle.state}</div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
                {lifecycle.error ?? lifecycle.history[lifecycle.history.length - 1]?.detail ?? "Waiting for the next verified state transition."}
                {" "}Refreshing or resuming never creates a second mint; a consumed mint cannot be reopened.
              </p>
            </div>
            {lifecycle.state === "RECOVERING" && <PassportRecovery agentId={agent.id} />}
          </div>
        </Panel>
      )}

      <div className="mt-8">
        <ReputationCard reputation={agentReputation(agent)} />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Section icon={<ShieldCheck className="size-5" />} title="Identity" count="immutable core">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div><dt className="micro text-faint">Agent name</dt><dd className="mt-1 text-ink">{agent.name}</dd></div>
            <div><dt className="micro text-faint">Token ID</dt><dd className="mt-1 font-mono text-ink">{agent.tokenId ? `#${agent.tokenId}` : "unminted"}</dd></div>
            <div><dt className="micro text-faint">Contract</dt><dd className="mt-1 break-all font-mono text-xs text-ink">{agent.contract ?? "-"}</dd></div>
            <div><dt className="micro text-faint">Blockchain</dt><dd className="mt-1 text-ink">{agent.chainId ? `chain ${agent.chainId}` : "-"}</dd></div>
            <div><dt className="micro text-faint">Owner</dt><dd className="mt-1"><AddressChip address={agent.owner} /></dd></div>
            <div><dt className="micro text-faint">Creator</dt><dd className="mt-1 text-ink">{creator?.name ?? agent.creatorId}</dd></div>
            <div><dt className="micro text-faint">Collection</dt><dd className="mt-1 text-ink">{collection?.name ?? "-"}</dd></div>
            <div><dt className="micro text-faint">Mint date</dt><dd className="mt-1 text-ink">{agent.mintedAt ? formatDate(agent.mintedAt) : "-"}</dd></div>
          </dl>
        </Section>

        <Section icon={<Dna className="size-5" />} title="Genesis" count={`${tier.name} - ${tier.rarityLabel}`}>
          <div className="flex flex-wrap items-center gap-3">
            <TierEmblem tier={tier} size={44} />
            <div>
              <div className="font-display text-lg font-semibold text-ink">{tier.name}</div>
              <div className="text-xs text-faint">{tier.rarityLabel} - max supply {tier.maxSupply > 0 ? tier.maxSupply : "open"}</div>
            </div>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-muted">{tier.description}</p>
          <dl className="mt-4 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
            <div><dt className="micro text-faint">Origin</dt><dd className="mt-1 text-ink">{g.originLabel}</dd></div>
            <div><dt className="micro text-faint">Source key</dt><dd className="mt-1 font-mono text-ink">{g.source ?? "legacy"}</dd></div>
            <div><dt className="micro text-faint">Edition</dt><dd className="mt-1 font-mono text-ink">{record ? `#${record.editionNumber}${record.supplyCap ? ` / ${record.supplyCap}` : " / open"}` : "legacy"}</dd></div>
            <div><dt className="micro text-faint">Policy version</dt><dd className="mt-1 font-mono text-ink">{record?.policyVersion ?? "legacy-policy"}</dd></div>
            <div><dt className="micro text-faint">Rarity method</dt><dd className="mt-1 text-ink">{record?.rarityBasis ?? "legacy_rarity_mapping"}</dd></div>
            <div><dt className="micro text-faint">Metadata</dt><dd className="mt-1 break-all font-mono text-[10px] text-ink">{record?.metadataCid ? `ipfs://${record.metadataCid}` : "pending"}</dd></div>
          </dl>
          {gaps.length > 0 && (
            <div className="mt-4 rounded-xl border border-gold/40 bg-gold/[0.06] p-3.5" data-provenance-gaps>
              <MicroLabel bright>Provenance gaps ({gaps.length})</MicroLabel>
              <ul className="mt-2 space-y-1.5 text-xs text-gold">
                {gaps.map((gap) => (
                  <li key={gap.field}><span className="font-medium">{gap.label}.</span> <span className="text-muted">{gap.detail}</span></li>
                ))}
              </ul>
              {sealed && <ProvenanceCompleter agentId={agent.id} gaps={gaps} owner={agent.owner} />}
            </div>
          )}
          {completions.length > 0 && (
            <div className="mt-4" data-provenance-completions>
              <MicroLabel>Owner attestations (append-only; sealed record unchanged)</MicroLabel>
              <ul className="mt-2 space-y-2 text-xs">
                {completions.map((c) => (
                  <li key={c.id} className="rounded-lg border border-line bg-obsidian/50 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-accent">{c.field}</span>
                      <span className="text-faint">{new Date(c.at).toLocaleString()}</span>
                    </div>
                    <div className="mt-1 break-words text-ink">
                      {c.field === "contributors" && Array.isArray(c.value)
                        ? c.value.map((x) => `${x.address.slice(0, 6)}…${x.address.slice(-4)} ${(x.bps / 100).toFixed(2)}%${x.role ? ` (${x.role})` : ""}`).join(" · ")
                        : String(c.value ?? "")}
                    </div>
                    <div className="mt-1 text-[10px] text-faint">Attested by <span className="font-mono">{c.attestedBy.slice(0, 6)}…{c.attestedBy.slice(-4)}</span></div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {record?.contributors && record.contributors.length > 1 && (
            <div className="mt-4">
              <MicroLabel>Collaborators (signed splits)</MicroLabel>
              <ul className="mt-2 space-y-1.5 text-xs">
                {record.contributors.map((c) => (
                  <li key={c.address} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-obsidian/50 px-3 py-1.5">
                    <AddressChip address={c.address} />
                    <span className="text-faint">{c.role} - {(c.bps / 100).toFixed(2)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {template && (
            <p className="mt-3 text-xs text-muted">Derived from template <span className="text-ink">{template.name}</span> ({template.id}). License: {template.license}</p>
          )}
          {parent && (
            <p className="mt-1 text-xs text-muted">Parent agent: <Link href={`/agents/${parent.id}`} className="text-accent hover:underline">{parent.name}</Link></p>
          )}
          {record?.source === "import" && (
            <p className="mt-3 rounded-lg border border-gold/30 bg-gold/5 p-2.5 text-xs text-gold">External import: this identity was imported from an external framework and is explicitly not a platform-native creation.</p>
          )}
          <div className="mt-4"><AttributionNote /></div>
        </Section>

        <Section icon={<Layers className="size-5" />} title="Capabilities" count={`${agent.capabilities.length} declared - ${verifiedCaps.length} verified`}>
          <MicroLabel>Declared in NFT metadata (claims, not proof)</MicroLabel>
          <div className="mt-2 flex flex-wrap gap-2">
            {agent.capabilities.length === 0 ? (
              <span className="text-sm text-faint">No capabilities declared.</span>
            ) : (
              agent.capabilities.map((c) => {
                const verified = verifiedCaps.includes(c);
                return (
                  <span key={c} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${verified ? "border-accent/40 bg-accent/10 text-accent" : "border-line bg-obsidian/60 text-ink"}`}>
                    {verified && <CheckCircle2 className="size-3" aria-hidden="true" />}
                    {capById(c)?.label ?? c}
                  </span>
                );
              })
            )}
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-obsidian/50 p-3.5">
              <MicroLabel>Configured</MicroLabel>
              <div className="mt-1 font-display text-xl font-semibold text-ink">{connection ? connection.capabilities.length : 0}</div>
              <div className="text-[11px] text-faint">{connection ? `${connection.adapter} / ${connection.model}` : "no runtime connected"}</div>
            </div>
            <div className="rounded-xl border border-line bg-obsidian/50 p-3.5">
              <MicroLabel>Verified rank</MicroLabel>
              <div className="mt-1 font-display text-xl font-semibold text-ink">{stats.rank}</div>
              <div className="text-[11px] text-faint">{stats.verifiedMatches} verified runs - avg {stats.verifiedAvgScore}</div>
            </div>
            <div className="rounded-xl border border-line bg-obsidian/50 p-3.5">
              <MicroLabel>Current credentials</MicroLabel>
              <div className="mt-1 font-display text-xl font-semibold text-ink">{validCreds.length}</div>
              <div className="text-[11px] text-faint">{staleCredCount} stale after version/runtime changes</div>
            </div>
          </div>
          {stats.exhibitionMatches > 0 && (
            <p className="mt-3 rounded-lg border border-line bg-obsidian/40 p-2.5 text-[11px] leading-relaxed text-muted">
              <span className="text-gold">Exhibition only:</span> {stats.exhibitionMatches} simulated match{stats.exhibitionMatches === 1 ? "" : "es"} are excluded from verified rank and credentials.
            </p>
          )}
        </Section>

        <Section icon={<Trophy className="size-5" />} title="Competitive history" count={`${stats.verifiedMatches} verified - ${stats.exhibitionMatches} exhibition`}>
          {worldRatings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
              No Arena matches yet. This agent is <span className="text-ink">{stats.rank}</span>.
            </div>
          ) : (
            <div className="space-y-3">
              {worldRatings.map(([worldId, w]) => (
                <div key={worldId} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-obsidian/50 px-4 py-3 text-sm">
                  <span className="font-medium capitalize text-ink">{worldId}</span>
                  <span className="text-xs text-faint">{w.wins}W / {w.matches}M - {w.verifiedMatches} verified</span>
                  <span className="font-mono font-semibold text-ink">{w.rating}</span>
                  <Badge tone="gold">{leagueForRating(w.rating).name}</Badge>
                </div>
              ))}
            </div>
          )}
          {matches.length > 0 && (
            <ul className="mt-4 divide-y divide-line/60 text-sm">
              {matches.slice(0, 6).map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`/arena/duels/${m.id}`} className="min-w-0 flex-1 truncate text-ink hover:text-accent">
                    {m.agentAName} <span className="text-faint">vs</span> {m.agentBName}
                  </Link>
                  <Badge tone={m.verified ? "accent" : "outline"}>{m.verified ? "Verified" : "Exhibition (simulated)"}</Badge>
                  <span className="font-mono text-xs text-muted">{m.scores.a}-{m.scores.b}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href={`/arena/agents/${agent.id}`} className="text-xs text-accent hover:underline">Full Arena profile</Link>
            <Link href="/arena#verified" className="text-xs text-accent hover:underline">Run a verified match</Link>
          </div>
        </Section>

        <Section icon={<Wrench className="size-5" />} title="Evolution" count={`v${agent.version}`}>
          {versions.length === 0 ? (
            <p className="text-sm text-faint">No version history recorded.</p>
          ) : (
            <ol className="space-y-3">
              {versions.map((v) => (
                <li key={v.id} className="flex items-start gap-3 rounded-xl border border-line bg-obsidian/50 p-3.5 text-sm">
                  <Clock className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-ink">v{v.version}</span>
                      <span className="text-xs text-faint">{formatDate(v.at)}</span>
                    </div>
                    <p className="mt-1 text-muted">{v.notes}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-4 text-[11px] leading-relaxed text-faint">
            Performance records are kept per agent version and runtime fingerprint and are never automatically inherited by a new version.
          </p>
        </Section>

        <Section icon={<Globe2 className="size-5" />} title="Metaverse" count={`${deployments.length} deployments`}>
          {deployments.length === 0 ? (
            <p className="text-sm text-faint">No metaverse deployments yet.</p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {deployments.map((d) => {
                const platform = db.platforms.find((p) => p.id === d.platformId);
                return (
                  <li key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-obsidian/50 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-ink">{platform?.name ?? d.platformId}</span>
                      <span className="text-xs text-faint">{d.region}{d.land ? ` - ${d.land}` : ""}</span>
                    </span>
                    <StatusPill status={d.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section icon={<ShieldCheck className="size-5" />} title="Ownership" count={`${transfers.length} transfers`}>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3"><dt className="text-faint">Current owner</dt><dd><AddressChip address={agent.owner} /></dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-faint">First minted</dt><dd className="text-ink">{mints[0]?.at ? formatDate(mints[0].at) : "-"}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-faint">Marketplace listing</dt><dd>{activeListing ? <Badge tone="accent">listed - {activeListing.priceEth} ETH</Badge> : <span className="text-faint">not listed</span>}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-faint">Active licenses</dt><dd className="font-mono text-ink">{licenses.filter((l) => l.status === "active").length}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-faint">Royalty</dt><dd className="font-mono text-ink">{agent.royaltyBps / 100}%</dd></div>
          </dl>
          <p className="mt-4 rounded-lg border border-line bg-obsidian/40 p-2.5 text-[11px] leading-relaxed text-muted">
            Token ownership controls transfers and listing rights. It does not expose runtime credentials or automatically grant execution permissions.
          </p>
          {transfers.length > 0 && (
            <ol className="mt-4 space-y-2 border-t border-line pt-4 text-xs">
              {transfers.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3">
                  <span className="text-muted">{t.title}</span>
                  <span className="font-mono text-faint">{formatDate(t.at)}</span>
                </li>
              ))}
            </ol>
          )}
        </Section>

        <Section icon={<ShieldCheck className="size-5" />} title="Verified credentials" count={`${validCreds.length} current / ${credentials.length} issued`}>
          {credentials.length === 0 ? (
            <p className="text-sm text-faint">No credentials issued yet. Connect a runtime and run a verified Arena challenge to earn evaluator-signed records.</p>
          ) : (
            <ul className="space-y-2.5">
              {credentials.map((c: ArenaCredential) => {
                const valid = validIds.has(c.id);
                const sigOk = c.verified ? verifyCredentialSignature(c) : false;
                return (
                  <li key={c.id} className="rounded-xl border border-line bg-obsidian/50 p-3.5 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium capitalize text-ink">{c.world}{c.capabilityId ? ` / ${capById(c.capabilityId)?.label ?? c.capabilityId}` : ""}</span>
                      <div className="flex flex-wrap gap-1.5">
                        {c.verified ? <Badge tone={valid ? "accent" : "outline"}>{valid ? "Verified - current" : "Stale (version/runtime changed)"}</Badge> : <Badge tone="outline">Exhibition (simulated)</Badge>}
                        <Badge tone="gold">{c.rank}</Badge>
                      </div>
                    </div>
                    <div className="mt-1 text-xs text-faint">
                      score <span className="font-mono text-ink">{c.score}</span> - {c.id} - {new Date(c.issuedAt).toISOString().slice(0, 10)}
                      {c.agentVersion ? ` - agent v${c.agentVersion}` : ""}
                    </div>
                    {c.verified && (
                      <div className="mt-1 break-all font-mono text-[10px] text-faint">
                        sig {sigOk ? "valid" : "INVALID"} - runtime {c.runtimeFingerprint?.slice(0, 12)}… - evidence {c.evidenceCid ?? "none"}
                      </div>
                    )}
                    {!c.verified && <div className="mt-1 font-mono text-[10px] text-faint">exhibition integrity {c.integrityHash.slice(0, 16)}…</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section icon={<Layers className="size-5" />} title="Runtime & execution access" count={connection ? `fingerprint ${connection.fingerprint.slice(0, 10)}…` : "unbound"}>
          {!connection ? (
            <p className="text-sm text-muted">No execution runtime connected. Ownership alone does not grant execution; configure a runtime in the Studio.</p>
          ) : (
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div><dt className="micro text-faint">Adapter</dt><dd className="mt-1 font-mono text-ink">{connection.adapter}</dd></div>
              <div><dt className="micro text-faint">Model</dt><dd className="mt-1 text-ink">{connection.model}</dd></div>
              <div><dt className="micro text-faint">Endpoint</dt><dd className="mt-1 break-all font-mono text-xs text-ink">{connection.endpoint}</dd></div>
              <div><dt className="micro text-faint">Credential</dt><dd className="mt-1 text-ink">{connection.credentialStored ? "encrypted in vault" : "platform key or missing"}</dd></div>
              <div><dt className="micro text-faint">Capabilities</dt><dd className="mt-1 text-ink">{connection.capabilities.join(", ")}</dd></div>
              <div><dt className="micro text-faint">Tools</dt><dd className="mt-1 font-mono text-xs text-ink">{connection.allowedTools.join(", ")}</dd></div>
              <div><dt className="micro text-faint">Fingerprint current</dt><dd className="mt-1 text-ink">{currentFp === connection.fingerprint ? "yes" : "changed - verified badges stale"}</dd></div>
              <div><dt className="micro text-faint">Active grants</dt><dd className="mt-1 font-mono text-ink">{grants.length}</dd></div>
            </dl>
          )}
        </Section>
      </div>

      {events.length > 0 && (
        <Panel className="mt-6 p-6">
          <MicroLabel bright>Genesis audit trail</MicroLabel>
          <ol className="mt-3 space-y-2 text-xs">
            {events.map((e) => (
              <li key={e.id} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2 last:border-0">
                <span className="min-w-0 text-muted"><span className="font-mono text-accent">{e.type}</span> - {e.detail}</span>
                <span className="shrink-0 font-mono text-faint">{new Date(e.at).toISOString().slice(0, 16).replace("T", " ")}</span>
              </li>
            ))}
          </ol>
        </Panel>
      )}

      <p className="mt-10 flex items-center justify-center gap-2 text-center text-[11px] text-faint">
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
        This passport is derived from live platform records. Runtime credentials and private configuration are never shown.
      </p>
    </div>
  );
}
