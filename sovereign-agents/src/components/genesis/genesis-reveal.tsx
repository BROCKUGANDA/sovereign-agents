"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AgentPortrait } from "@/components/ui/portrait";
import { usePrefs } from "@/stores/prefs";
import { useIsClient } from "@/lib/client-hooks";
import { GENESIS_TIERS, identityGlyph, TIER_BY_ID, type GenesisTierId } from "@/lib/genesis";
import { getVfxProfile } from "@/lib/genesis/vfx-registry";
import { capById } from "@/lib/catalog";
import type { Agent } from "@/lib/types";
import { GenesisStage, RevealProgress, TierBadge, TierEmblem, REVEAL_PHASES } from "./genesis-ui";

export interface RevealAgent {
  id: string;
  name: string;
  tagline: string;
  category: string;
  rarity: string;
  genesisTier?: string;
  version: string;
  tokenId?: string;
  chainId?: number;
  owner: string;
  creatorId: string;
  capabilities: string[];
  form: Agent["form"];
  status: string;
  mintedAt?: string;
  originLabel?: string;
  source?: string | null;
  editionNumber?: number | null;
  supplyCap?: number | null;
  legacy?: boolean;
}

/**
 * Cinematic genesis reveal.
 *
 * Synchronized with real state: the sequence only starts once the agent is a
 * verified on-chain mint (`verified` is true). If the visitor closes or
 * refreshes the browser, the verified mint can be replayed without minting
 * again — playback never triggers any transaction.
 */
export function GenesisReveal({
  agent,
  creatorName,
  collectionName,
  acknowledgementRequired = false,
  preview = false,
  event: requestedEvent,
}: {
  agent: RevealAgent;
  creatorName?: string;
  collectionName?: string;
  acknowledgementRequired?: boolean;
  preview?: boolean;
  event?: import("@/lib/genesis/vfx-registry").IntroEvent;
}) {
  const isClient = useIsClient();
  const event = preview ? "preview" : requestedEvent ?? "genesis";
  const genesisEvent = event === "genesis";
  const acked = useRef(false);
  const motion = usePrefs((s) => s.motion);
  const systemReduced =
    isClient && typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reduced = motion === "reduced" || (motion === "system" && systemReduced);

  const tier = TIER_BY_ID[(agent.genesisTier as GenesisTierId) ?? ""] ?? GENESIS_TIERS.find((t) => t.name === agent.genesisTier) ?? GENESIS_TIERS[0];
  const [stage, setStage] = useState(reduced ? REVEAL_PHASES.length - 1 : 0);
  const [playing, setPlaying] = useState(!reduced);
  const [sound, setSound] = useState(false);
  const [soundUnavailable, setSoundUnavailable] = useState(false);

  const glyphSvg = useMemo(() => identityGlyph(agent.id, tier, 64), [agent.id, tier]);

  useEffect(() => {
    if (!playing || reduced) return;
    if (stage >= REVEAL_PHASES.length - 1) {
      const stop = setTimeout(() => setPlaying(false), 0);
      return () => clearTimeout(stop);
    }
    const delay = Math.max(500, Math.round(tier.revealMs / REVEAL_PHASES.length));
    const timer = setTimeout(() => setStage((s) => s + 1), delay);
    return () => clearTimeout(timer);
  }, [playing, stage, reduced, tier.revealMs]);

  const replay = () => {
    setStage(0);
    setPlaying(true);
  };

  // Server-verified acknowledgement only: the presentation unlocks after the
  // mint + metadata are verified. Acknowledging never triggers a transaction.
  useEffect(() => {
    if (!acknowledgementRequired || !genesisEvent || acked.current) return;
    if (stage < REVEAL_PHASES.length - 1) return;
    acked.current = true;
    void fetch(`/api/genesis/agents/${encodeURIComponent(agent.id)}/presentation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "acknowledge" }),
    }).catch(() => {
      acked.current = false;
    });
  }, [acknowledgementRequired, genesisEvent, stage, agent.id]);

  const toggleSound = () => {
    if (!sound) {
      const Ctx = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) {
        setSoundUnavailable(true);
        return;
      }
      const profileAudio = getVfxProfile(tier.id, event).audioProfile ?? { toneHz: 220, harmonyHz: 330, durationMs: 1600 };
      try {
        const ctx = new Ctx();
        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.3);
        master.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + profileAudio.durationMs / 1000);
        master.connect(ctx.destination);
        for (const [freq, type] of [[profileAudio.toneHz, "sine"], [profileAudio.harmonyHz, "triangle"]] as const) {
          const osc = ctx.createOscillator();
          osc.type = type;
          osc.frequency.value = freq;
          osc.connect(master);
          osc.start();
          osc.stop(ctx.currentTime + profileAudio.durationMs / 1000 + 0.05);
        }
        setSound(true);
        setTimeout(() => setSound(false), profileAudio.durationMs);
      } catch {
        setSoundUnavailable(true);
      }
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/genesis" className="text-sm text-muted hover:text-ink">← Genesis</Link>
        <span className="text-faint">/</span>
        <span className="font-mono text-xs text-faint">{agent.id}</span>
        <TierBadge tier={tier} />
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1.05fr_1fr]">
        {/* stage */}
        <div className="space-y-4">
          <GenesisStage
            tier={tier}
            glyphSvg={glyphSvg}
            portrait={<AgentPortrait form={agent.form} seed={agent.id} className="size-full" />}
            agentName={agent.name}
            stage={stage}
            reduced={reduced}
            seed={agent.id}
            event={event}
            className="max-w-[560px]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" onClick={replay} icon={<RotateCcw className="size-3.5" />}>
              Replay genesis
            </Button>
            {!reduced && (
              <Button size="sm" variant="secondary" onClick={() => setPlaying((p) => !p)} icon={playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}>
                {playing ? "Pause" : "Resume"}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={toggleSound} icon={sound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}>
              {soundUnavailable ? "Sound unavailable" : sound ? "Sound on" : "Sound"}
            </Button>
            {reduced && <span className="text-[11px] text-faint">Reduced motion - sequence shown in its static end state.</span>}
            {preview && <span className="text-[11px] text-gold">Preview only - no on-chain claim</span>}
          </div>
          <RevealProgress stage={stage} />
        </div>

        {/* identity panel */}
        <div className="space-y-5">
          <Panel glow className="relative overflow-hidden p-6">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(to right, transparent, ${tier.accent}, transparent)` }} aria-hidden="true" />
            <div className="flex items-center gap-3">
              <TierEmblem tier={tier} size={48} />
              <div>
                <MicroLabel className="text-accent">Genesis Tier {tier.numeral}</MicroLabel>
                <div className="font-display text-xl font-semibold tracking-tight text-ink">{tier.name}</div>
              </div>
              <Badge tone="outline" className="ml-auto">{tier.rarityLabel}</Badge>
            </div>
            <h1 className="mt-5 font-display text-4xl font-semibold tracking-tight text-ink md:text-[44px] md:leading-[1.05]">
              {agent.name}
            </h1>
            <p className="mt-2 text-lg text-muted">{agent.tagline}</p>
            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="micro text-faint">Version</dt>
                <dd className="mt-0.5 font-mono text-ink">v{agent.version}</dd>
              </div>
              <div>
                <dt className="micro text-faint">Status</dt>
                <dd className="mt-0.5 text-ink capitalize">{agent.status}</dd>
              </div>
              <div>
                <dt className="micro text-faint">Token</dt>
                <dd className="mt-0.5 font-mono text-ink">{agent.tokenId ? `#${agent.tokenId}` : "unminted"}</dd>
              </div>
              <div>
                <dt className="micro text-faint">Creator</dt>
                <dd className="mt-0.5 text-ink">{creatorName ?? agent.creatorId}</dd>
              </div>
              <div>
                <dt className="micro text-faint">Origin</dt>
                <dd className="mt-0.5 text-ink">{agent.originLabel ?? "Legacy Genesis"}{agent.legacy ? " (legacy)" : ""}</dd>
              </div>
              <div>
                <dt className="micro text-faint">Edition</dt>
                <dd className="mt-0.5 font-mono text-ink">
                  {agent.editionNumber ? `#${agent.editionNumber}${agent.supplyCap ? ` / ${agent.supplyCap}` : " / open"}` : tier.rarityLabel}
                </dd>
              </div>
              {collectionName && (
                <div>
                  <dt className="micro text-faint">Collection</dt>
                  <dd className="mt-0.5 text-ink">{collectionName}</dd>
                </div>
              )}
              {agent.mintedAt && (
                <div>
                  <dt className="micro text-faint">Minted</dt>
                  <dd className="mt-0.5 font-mono text-ink">{new Date(agent.mintedAt).toISOString().slice(0, 10)}</dd>
                </div>
              )}
            </dl>
            <p className="mt-4 border-t border-line pt-4 text-xs leading-relaxed text-muted">
              {tier.description}
            </p>
          </Panel>

          <Panel className={stage >= 4 ? "p-6" : "p-6 opacity-60"}>
            <MicroLabel bright>Capability reveal · declared</MicroLabel>
            {agent.capabilities.length === 0 ? (
              <p className="mt-3 text-sm text-faint">No capabilities declared.</p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {agent.capabilities.map((c) => (
                  <span key={c} className="rounded-lg border border-line bg-obsidian/60 px-2.5 py-1 text-xs text-ink">
                    {capById(c)?.label ?? c}
                  </span>
                ))}
              </div>
            )}
            <p className="mt-4 text-[11px] leading-relaxed text-faint">
              Declared capabilities are not verified capabilities. Only passing an independently evaluated Arena challenge earns a verified record.
            </p>
          </Panel>

          <Panel className="p-6">
            <MicroLabel bright>Tier effects</MicroLabel>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {tier.vfx.map((v) => (
                <li key={v} className="flex items-center gap-2 text-sm text-muted">
                  <span className="size-1.5 rounded-full" style={{ backgroundColor: tier.accent }} aria-hidden="true" />
                  {v}
                </li>
              ))}
            </ul>
          </Panel>

          <div className="flex flex-wrap gap-3">
            <Button variant="primary" href={`/agents/${agent.id}/passport`} icon={<ArrowRight className="size-4" />}>
              Agent Passport
            </Button>
            <Button variant="secondary" href={`/arena/training?agent=${agent.id}`}>
              Test in the Arena
            </Button>
            <Button variant="ghost" href={`/agents/${agent.id}`}>
              Public profile
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
