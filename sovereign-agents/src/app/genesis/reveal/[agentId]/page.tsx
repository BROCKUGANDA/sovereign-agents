import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { resolveGenesis, isRevealUnlocked, getMintLifecycle, getGenesisRecord, eligibleIntroEvents } from "@/lib/genesis-protocol";
import type { IntroEvent } from "@/lib/genesis/vfx-registry";
import { GenesisReveal } from "@/components/genesis/genesis-reveal";
import { Panel } from "@/components/ui/panel";
import { TierBadge } from "@/components/genesis/genesis-ui";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ agentId: string }> }): Promise<Metadata> {
  const { agentId } = await params;
  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) return { title: "Agent not found" };
  const g = resolveGenesis(agent);
  return {
    title: `${agent.name} - ${g.tier.name} Genesis Reveal`,
    description: `Genesis reveal for ${agent.name} - ${g.tier.name} tier (${g.tier.rarityLabel}) from ${g.originLabel}.`,
  };
}

export default async function GenesisRevealPage({
  params,
  searchParams,
}: {
  params: Promise<{ agentId: string }>;
  searchParams: Promise<{ preview?: string; event?: string }>;
}) {
  const { agentId } = await params;
  const { preview, event: eventParam } = await searchParams;
  const agent = db.agents.find((a) => a.id === agentId);
  if (!agent) notFound();
  const g = resolveGenesis(agent);
  const unlocked = isRevealUnlocked(agent);
  const eligible = eligibleIntroEvents(agent);
  const requestedEvent = (eventParam && ["genesis", "arena_entrance", "victory", "evolution", "metaverse_arrival"].includes(eventParam) ? eventParam : "genesis") as IntroEvent;
  // Only server-verified events may drive an introduction.
  const activeEvent: IntroEvent = eligible.includes(requestedEvent) ? requestedEvent : "genesis";
  const eventRefused = eventParam && eventParam !== activeEvent;
  const record = getGenesisRecord(agentId);
  const lifecycle = getMintLifecycle(agentId);
  const previewMode = preview === "1" && agent.status === "draft";

  if (!unlocked && !previewMode) {
    const recovering = lifecycle?.state === "RECOVERING" || (lifecycle?.state === "FAILED" && !!lifecycle?.txHash);
    return (
      <div className="mx-auto max-w-3xl px-6 pb-24 pt-28 md:pt-32" data-reveal-locked="true">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/genesis" className="text-sm text-muted hover:text-ink">← Genesis</Link>
          <span className="text-faint">/</span>
          <span className="font-mono text-xs text-faint">{agent.id}</span>
          <TierBadge tier={g.tier} />
        </div>
        <Panel className="mt-6 p-8">
          <div className="micro text-gold">Presentation locked</div>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink">Genesis reveal unlocks after the mint is verified</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            {agent.name} has no verified on-chain mint with matching metadata yet. The presentation starts only after the transaction is confirmed
            and the metadata is checked against the authoritative genesis record. A reveal never triggers a transaction and never appears for an
            unverified mint.
          </p>
          <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="micro text-faint">Mint state</dt><dd className="mt-1 font-mono text-ink">{lifecycle?.state ?? "NO_LIFECYCLE"}</dd></div>
            <div><dt className="micro text-faint">Agent status</dt><dd className="mt-1 capitalize text-ink">{agent.status}</dd></div>
            <div><dt className="micro text-faint">Genesis record</dt><dd className="mt-1 text-ink">{record ? `${record.status} · ${record.confirmationState}` : "not prepared"}</dd></div>
            <div><dt className="micro text-faint">Assigned tier</dt><dd className="mt-1 text-ink">{g.tier.name} {g.legacy ? "(legacy fallback)" : ""}</dd></div>
          </dl>
          {lifecycle?.error && (
            <p className="mt-5 rounded-xl border border-danger/30 bg-danger/5 p-3 text-xs text-danger">{lifecycle.error}</p>
          )}
          {recovering && agent.owner && (
            <p className="mt-4 text-xs leading-relaxed text-muted">
              A confirmed mint whose metadata failed verification stays locked in <span className="font-mono">RECOVERING</span> until the owner or an
              administrator re-runs metadata verification from the Agent Passport. It can never be minted a second time.
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="primary" href={`/agents/${agent.id}`}>Open agent</Button>
            <Button variant="secondary" href={`/agents/${agent.id}/passport`}>Agent passport</Button>
            <Button variant="ghost" href={`/agents/${agent.id}`}>Recover metadata from passport</Button>
          </div>
        </Panel>
      </div>
    );
  }

  const creator = db.creators.find((c) => c.id === agent.creatorId);
  const collection = db.collections.find((c) => c.id === agent.collectionId);
  const genesisCollection = g.record?.collectionId ? db.genesisCollections.find((c) => c.id === g.record?.collectionId) : undefined;

  return (
    <div data-reveal-unlocked="true" data-genesis-tier={g.tier.id} data-genesis-source={g.source ?? "legacy"} data-intro-event={activeEvent}>
      {eligible.length > 0 && (
        <nav aria-label="Verified agent introductions" className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-6 pt-28 md:pt-32">
          <span className="micro text-faint">Verified introductions</span>
          {eligible.map((ev) => (
            <Link
              key={ev}
              href={`/genesis/reveal/${agent.id}?event=${ev}`}
              className={`rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] ${ev === activeEvent ? "border-accent/50 bg-accent/10 text-accent" : "border-line text-muted hover:text-ink"}`}
            >
              {ev.replace(/_/g, " ")}
            </Link>
          ))}
          {eventRefused && <span className="text-[11px] text-gold">Requested introduction is not verified for this agent.</span>}
        </nav>
      )}
      <div className={eligible.length > 0 ? "-mt-16 md:-mt-20" : ""}>
      <GenesisReveal
        agent={{
          id: agent.id,
          name: agent.name,
          tagline: agent.tagline,
          category: agent.category,
          rarity: agent.rarity,
          genesisTier: g.tier.id,
          version: agent.version,
          tokenId: agent.tokenId,
          chainId: agent.chainId,
          owner: agent.owner,
          creatorId: agent.creatorId,
          capabilities: agent.capabilities,
          form: agent.form,
          status: agent.status,
          mintedAt: agent.mintedAt,
          originLabel: g.originLabel,
          source: g.source,
          editionNumber: g.record?.editionNumber ?? null,
          supplyCap: g.record?.supplyCap ?? null,
          legacy: g.legacy,
        }}
        creatorName={creator?.name}
        collectionName={genesisCollection?.name ?? collection?.name}
        acknowledgementRequired={!!g.record && g.record.status === "verified" && !g.record.revealAcknowledgedAt}
        preview={previewMode}
        event={activeEvent}
      />
      </div>
    </div>
  );
}
