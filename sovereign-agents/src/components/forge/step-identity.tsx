"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, X } from "lucide-react";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip, Field, Input, Select, Slider, Textarea } from "@/components/ui/input";
import { Panel, Skeleton } from "@/components/ui/panel";
import { AgentPortrait } from "@/components/ui/portrait";
import { useDraft, slugify } from "@/stores/draft";
import { WizardFooter, useMounted } from "@/components/forge/wizard-shell";
import { CATEGORIES, LANGUAGES } from "@/lib/catalog";
import type { Rarity } from "@/lib/types";
import { cn } from "@/lib/utils";

const RARITIES: { id: Rarity; label: string; blurb: string }[] = [
  { id: "standard", label: "Standard", blurb: "Open-edition energy. Surfaces often, judged slowly." },
  { id: "rare", label: "Rare", blurb: "Limited series with deeper marketplace visibility." },
  { id: "epic", label: "Epic", blurb: "Curated tier — featured in collections and quests." },
  { id: "mythic", label: "Mythic", blurb: "One-of-one gravitas. A collector's centerpiece." },
];

const AVAILABILITY = ["On-demand", "Scheduled", "Always-on", "By contract"];

export function IdentityStep() {
  const mounted = useMounted();
  const draft = useDraft((s) => s.draft);
  const update = useDraft((s) => s.update);
  const toggleLanguage = useDraft((s) => s.toggleLanguage);

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [identifierEdited, setIdentifierEdited] = useState(false);
  const [newTrait, setNewTrait] = useState("");

  const nameOk = draft.name.trim().length >= 2 && draft.name.trim().length <= 40;
  const taglineOk = draft.tagline.trim().length >= 1 && draft.tagline.length <= 90;
  const identifierOk = draft.identifier === "" || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.identifier);
  const descriptionOk = draft.description.trim().length >= 40;

  const touch = (k: string) => setTouched((t) => ({ ...t, [k]: true }));
  const show = (k: string, ok: boolean) => (touched[k] ? !ok : false);

  const validate = () => {
    setTouched({ name: true, tagline: true, identifier: true });
    return nameOk && taglineOk && identifierOk;
  };

  if (!mounted) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-8">
          <Skeleton className="h-64" />
          <Skeleton className="h-80" />
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  const categoryLabel = CATEGORIES.find((c) => c.id === draft.category)?.label ?? draft.category;
  const previewSeed = draft.identifier || slugify(draft.name) || "forge";

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      {/* ── form column ── */}
      <div className="space-y-8">
        <Panel className="p-6 md:p-8">
          <MicroLabel className="text-accent">core identity</MicroLabel>
          <div className="mt-6 space-y-6">
            <div className="grid gap-6 sm:grid-cols-2">
              <Field
                label="Agent name"
                required
                hint={`${draft.name.trim().length} / 40`}
                error={show("name", nameOk) ? "Name must be 2–40 characters." : undefined}
              >
                <Input
                  value={draft.name}
                  onChange={(e) => {
                    update({ name: e.target.value });
                    if (!identifierEdited) update({ identifier: slugify(e.target.value) });
                  }}
                  onBlur={() => touch("name")}
                  placeholder="e.g. ATLAS-7"
                  maxLength={60}
                  aria-invalid={touched.name && !nameOk}
                />
              </Field>
              <Field
                label="Unique identifier"
                hint="urls + metadata slug"
                error={show("identifier", identifierOk) ? "Lowercase letters, numbers and dashes only." : undefined}
              >
                <Input
                  value={draft.identifier}
                  onChange={(e) => {
                    setIdentifierEdited(true);
                    update({ identifier: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") });
                  }}
                  onBlur={() => touch("identifier")}
                  placeholder="auto-generated-from-name"
                  className="font-mono text-[13px]"
                />
              </Field>
            </div>

            <Field
              label="Tagline"
              required
              hint={`${draft.tagline.length} / 90`}
              error={show("tagline", taglineOk) ? (draft.tagline.length > 90 ? "Keep the tagline within 90 characters." : "A tagline is required.") : undefined}
            >
              <Input
                value={draft.tagline}
                onChange={(e) => update({ tagline: e.target.value.slice(0, 94) })}
                onBlur={() => touch("tagline")}
                placeholder="One line the metaverse will remember you by"
              />
            </Field>

            <Field
              label="Description"
              hint={`${draft.description.trim().length} / 40 min`}
              error={touched.description && !descriptionOk ? `Add ${40 - draft.description.trim().length} more characters for mint readiness.` : undefined}
            >
              <Textarea
                value={draft.description}
                onChange={(e) => update({ description: e.target.value })}
                onBlur={() => touch("description")}
                placeholder="What is this agent, who forged it, and what should the world expect when it speaks?"
                className="min-h-36"
              />
            </Field>

            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Category">
                <Select value={draft.category} onChange={(e) => update({ category: e.target.value })}>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Availability">
                <Select value={draft.availability} onChange={(e) => update({ availability: e.target.value })}>
                  {AVAILABILITY.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field label="Languages" hint={`up to 5 · ${draft.languages.length}/5 selected`}>
              <div className="flex flex-wrap gap-2 pt-1">
                {LANGUAGES.map((lang) => {
                  const active = draft.languages.includes(lang);
                  const full = draft.languages.length >= 5;
                  return (
                    <Chip
                      key={lang}
                      active={active}
                      onClick={() => {
                        if (!active && full) return;
                        toggleLanguage(lang);
                      }}
                      className={cn(!active && full && "cursor-not-allowed opacity-40")}
                    >
                      {lang}
                    </Chip>
                  );
                })}
              </div>
            </Field>
          </div>
        </Panel>

        <Panel className="p-6 md:p-8">
          <div className="flex items-center justify-between">
            <MicroLabel className="text-accent">rarity class</MicroLabel>
            <span className="micro !text-[8px]">affects marketplace surfacing</span>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {RARITIES.map((r) => {
              const active = draft.rarity === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => update({ rarity: r.id })}
                  className={cn(
                    "rounded-xl border p-4 text-left transition-all duration-200",
                    active
                      ? "border-accent/60 bg-accent/[0.07] shadow-[0_0_28px_-10px_rgba(46,230,168,0.55)]"
                      : "border-line bg-obsidian/50 hover:border-line hover:bg-raised/40"
                  )}
                  aria-pressed={active}
                >
                  <div className="flex items-center justify-between">
                    <span className={cn("text-sm font-medium", active ? "text-ink" : "text-muted")}>{r.label}</span>
                    <StatusPill status={r.id} />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-faint">{r.blurb}</p>
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel className="p-6 md:p-8">
          <div className="flex items-center justify-between">
            <MicroLabel className="text-accent">personality traits</MicroLabel>
            <span className="micro !text-[8px]">{draft.traits.length}/8 traits</span>
          </div>
          <div className="mt-6 space-y-5">
            <AnimatePresence initial={false}>
              {draft.traits.map((t, i) => (
                <motion.div
                  key={t.label + i}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex-1">
                      <Slider
                        label={t.label}
                        value={t.value}
                        min={0}
                        max={100}
                        step={1}
                        format={(v) => `${v}`}
                        onChange={(v) => {
                          const traits = draft.traits.map((x, xi) => (xi === i ? { ...x, value: v } : x));
                          update({ traits });
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => update({ traits: draft.traits.filter((_, xi) => xi !== i) })}
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-line text-faint transition-colors hover:border-danger/50 hover:text-danger"
                      aria-label={`Remove trait ${t.label}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {draft.traits.length === 0 && (
              <p className="rounded-xl border border-dashed border-line px-4 py-5 text-center text-xs text-faint">
                No traits declared — the vessel will default to a neutral temperament.
              </p>
            )}

            <div className="flex gap-2.5">
              <Input
                value={newTrait}
                onChange={(e) => setNewTrait(e.target.value)}
                placeholder="Add a trait — e.g. Patience, Audacity, Tact"
                maxLength={24}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTrait();
                  }
                }}
              />
              <Button
                variant="outline"
                icon={<Plus className="size-4" />}
                onClick={addTrait}
                disabled={draft.traits.length >= 8}
              >
                Add trait
              </Button>
            </div>
          </div>
        </Panel>
      </div>

      {/* ── live preview column ── */}
      <div className="lg:sticky lg:top-28 lg:self-start">
        <Panel glow className="overflow-hidden">
          <div className="border-b border-line bg-obsidian/50 px-5 py-3">
            <div className="flex items-center justify-between">
              <MicroLabel className="text-accent">identity card · live</MicroLabel>
              <StatusPill status={draft.rarity} />
            </div>
          </div>
          <div className="relative aspect-square border-b border-line bg-void/50">
            <AgentPortrait form={draft.form} seed={previewSeed} showRarity={draft.rarity} className="absolute inset-0" />
          </div>
          <div className="space-y-4 p-5">
            <div>
              <div className="font-display text-xl font-semibold tracking-tight text-ink">
                {draft.name.trim() || "Unnamed vessel"}
              </div>
              <div className="mt-1 text-[13px] leading-snug text-muted">
                {draft.tagline.trim() || "The tagline will appear here as you type."}
              </div>
            </div>
            <div className="space-y-2.5 border-t border-line pt-4 text-xs">
              <Row label="identifier" value={draft.identifier ? `@${draft.identifier}` : "—"} mono />
              <Row label="category" value={categoryLabel} />
              <Row label="availability" value={draft.availability} />
              <Row label="languages" value={draft.languages.length ? draft.languages.join(" · ") : "—"} />
              <Row
                label="description"
                value={descriptionOk ? "mint-ready" : `${draft.description.trim().length}/40 min`}
                tone={descriptionOk ? "text-accent" : "text-gold"}
              />
            </div>
            {draft.traits.length > 0 && (
              <div className="flex flex-wrap gap-1.5 border-t border-line pt-4">
                {draft.traits.map((t, i) => (
                  <Badge key={t.label + i} tone="outline">
                    {t.label} {t.value}
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </Panel>
      </div>

      <WizardFooter canContinue={nameOk && taglineOk && identifierOk} validate={validate} />
    </div>
  );

  function addTrait() {
    const label = newTrait.trim();
    if (!label) return;
    if (draft.traits.length >= 8) return;
    if (draft.traits.some((t) => t.label.toLowerCase() === label.toLowerCase())) {
      setNewTrait("");
      return;
    }
    update({ traits: [...draft.traits, { label, value: 70 }] });
    setNewTrait("");
  }
}

function Row({ label, value, mono, tone }: { label: string; value: string; mono?: boolean; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="micro">{label}</span>
      <span className={cn("truncate text-right", mono && "font-mono", tone ?? "text-ink")}>{value}</span>
    </div>
  );
}
