"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Fingerprint, Gem, Box, ShieldCheck, Trash2, Play, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Panel, SectionHeading, EmptyState } from "@/components/ui/panel";
import { Modal } from "@/components/ui/modal";
import { AgentPortrait } from "@/components/ui/portrait";
import { AgentCard } from "@/components/ui/agent-card";
import { Stepper } from "@/components/ui/tabs";
import { useDraft } from "@/stores/draft";
import { WIZARD_STEPS, useMounted } from "@/components/forge/wizard-shell";
import { capById, CATEGORIES } from "@/lib/catalog";
import type { Agent } from "@/lib/types";

const TIPS = [
  {
    icon: Fingerprint,
    title: "Identity first",
    body: "Name, tagline and traits are signed into the token metadata — get them right before anything else.",
  },
  {
    icon: Box,
    title: "The vessel matters",
    body: "Form geometry and aurora tuning carry across every metaverse your agent will ever walk into.",
  },
  {
    icon: ShieldCheck,
    title: "Minting seals provenance",
    body: "The ERC-721 mint freezes your authorship. Every future sale routes royalties back to you.",
  },
  {
    icon: Gem,
    title: "Rarity is a lens, not a lock",
    body: "Rarity changes how marketplaces surface your agent — capabilities are what make it useful.",
  },
];

export function CreateEntry({ recentAgents }: { recentAgents: Agent[] }) {
  const mounted = useMounted();
  const draft = useDraft((s) => s.draft);
  const reset = useDraft((s) => s.reset);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const hasDraft = mounted && draft.name.trim().length > 0;
  const categoryLabel = CATEGORIES.find((c) => c.id === draft.category)?.label ?? draft.category;

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      {/* ── hero ── */}
      <div className="grid-bg relative overflow-hidden rounded-3xl border border-line bg-obsidian/60 px-6 py-16 md:px-14 md:py-24">
        <div
          className="pointer-events-none absolute -left-40 -top-48 size-[560px] rounded-full opacity-30 blur-3xl"
          style={{ background: "radial-gradient(closest-side, rgba(46,230,168,0.5), transparent)" }}
        />
        <div
          className="pointer-events-none absolute -bottom-56 -right-32 size-[620px] rounded-full opacity-25 blur-3xl"
          style={{ background: "radial-gradient(closest-side, rgba(143,123,255,0.55), transparent)" }}
        />
        <div className="relative max-w-3xl">
          <div className="flex items-center gap-3">
            <span className="size-1.5 rounded-full bg-accent shadow-[0_0_12px_rgba(46,230,168,0.9)] animate-pulse-glow" />
            <MicroLabel className="text-accent">identity forge · agent creation wizard</MicroLabel>
          </div>
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 font-display text-5xl font-semibold leading-[1.04] tracking-tight text-ink md:text-7xl"
          >
            Forge a <span className="text-spectrum">sovereign</span> identity
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="mt-6 max-w-xl text-[15px] leading-relaxed text-muted md:text-base"
          >
            An agent is not a chat window — it is a being with a name, a vessel, a set of declared
            capabilities and an unbroken chain of custody. Walk the five stages of the forge and
            mint an identity that no platform can revoke.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="mt-9 flex flex-wrap items-center gap-4"
          >
            <Button variant="primary" size="lg" href="/create/identity" trailing={<ArrowUpRight className="size-4" />}>
              Begin forging
            </Button>
            <Button variant="secondary" size="lg" href="/studio">
              Enter the Studio
            </Button>
          </motion.div>
          <div className="mt-12 max-w-2xl">
            <div className="micro mb-3">five stages · one identity</div>
            <Stepper steps={WIZARD_STEPS.map((s) => ({ id: s.id, label: s.label }))} current={0} />
          </div>
        </div>
      </div>

      {/* ── draft + recent ── */}
      <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_380px]">
        <div>
          <SectionHeading
            eyebrow="fresh from the forge"
            title="Recently forged agents"
            description="Identities minted through the forge, now living on-chain and inside the metaverse."
          />
          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            {recentAgents.length === 0 ? (
              <div className="sm:col-span-2">
                <EmptyState
                  title="No minted agents yet"
                  description="Be the first — walk the forge and mint the platform's inaugural sovereign identity."
                  icon={<Gem className="size-8" />}
                  action={<Button variant="outline" href="/create/identity">Start the forge</Button>}
                />
              </div>
            ) : (
              recentAgents.slice(0, 4).map((agent, i) => (
                <motion.div
                  key={agent.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-40px" }}
                  transition={{ duration: 0.5, delay: i * 0.07 }}
                >
                  <AgentCard agent={agent} />
                </motion.div>
              ))
            )}
          </div>
        </div>

        <div className="space-y-6">
          {/* your draft */}
          <Panel glow className="p-6">
            <div className="flex items-center justify-between">
              <MicroLabel className="text-accent">your draft</MicroLabel>
              {hasDraft && <Badge tone="accent" dot>in progress</Badge>}
            </div>
            {!hasDraft ? (
              <div className="mt-5">
                <p className="text-sm leading-relaxed text-muted">
                  The forge is cold. No draft in progress — everything you enter is kept locally on
                  this device until you mint.
                </p>
                <Button variant="outline" size="sm" className="mt-5" href="/create/identity">
                  Ignite the forge
                </Button>
              </div>
            ) : (
              <div className="mt-5">
                <div className="flex items-center gap-4 rounded-xl border border-line bg-obsidian/60 p-4">
                  <div className="size-16 shrink-0 overflow-hidden rounded-lg border border-line">
                    <AgentPortrait form={draft.form} seed={draft.identifier || draft.name} />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-display text-base font-semibold text-ink">{draft.name}</div>
                    <div className="mt-0.5 truncate text-xs text-muted">{draft.tagline || "No tagline yet"}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <StatusPill status={draft.rarity} />
                      <Badge tone="outline">{categoryLabel}</Badge>
                    </div>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-line bg-obsidian/50 px-2 py-2.5">
                    <div className="font-mono text-sm text-ink">{draft.capabilities.length}</div>
                    <div className="micro !text-[8px] mt-1">capabilities</div>
                  </div>
                  <div className="rounded-lg border border-line bg-obsidian/50 px-2 py-2.5">
                    <div className="font-mono text-sm text-ink">{draft.traits.length}</div>
                    <div className="micro !text-[8px] mt-1">traits</div>
                  </div>
                  <div className="rounded-lg border border-line bg-obsidian/50 px-2 py-2.5">
                    <div className="font-mono text-sm text-ink">{draft.royaltyBps / 100}%</div>
                    <div className="micro !text-[8px] mt-1">royalty</div>
                  </div>
                </div>
                {draft.capabilities.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {draft.capabilities.slice(0, 4).map((c) => (
                      <Badge key={c} tone="outline">{capById(c)?.short ?? c}</Badge>
                    ))}
                  </div>
                )}
                <div className="mt-5 flex gap-2.5">
                  <Button variant="primary" size="sm" className="flex-1" href="/create/identity" icon={<Play className="size-3.5" />}>
                    Resume
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => setConfirmDiscard(true)} icon={<Trash2 className="size-3.5" />}>
                    Discard
                  </Button>
                </div>
              </div>
            )}
          </Panel>

          {/* tips */}
          <Panel className="p-6">
            <MicroLabel className="text-accent">forge notes</MicroLabel>
            <div className="mt-5 space-y-5">
              {TIPS.map((t) => (
                <div key={t.title} className="flex gap-3.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line bg-obsidian/60 text-accent">
                    <t.icon className="size-4" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-ink">{t.title}</div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{t.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      {/* discard confirm */}
      <Modal open={confirmDiscard} onClose={() => setConfirmDiscard(false)} eyebrow="Discard draft" title="Burn the unfinished vessel?">
        <p className="text-sm leading-relaxed text-muted">
          This erases <span className="font-medium text-ink">{draft.name}</span> and every stage you
          have configured — identity, vessel, capabilities and metadata. The draft lives only in
          this browser, so nothing on-chain is affected.
        </p>
        <div className="mt-6 flex gap-3">
          <Button variant="secondary" full onClick={() => setConfirmDiscard(false)}>
            Keep the draft
          </Button>
          <Button
            variant="danger"
            full
            onClick={() => {
              reset();
              setConfirmDiscard(false);
            }}
          >
            Discard permanently
          </Button>
        </div>
      </Modal>
    </div>
  );
}
