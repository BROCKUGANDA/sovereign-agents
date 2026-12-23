"use client";

import { motion } from "framer-motion";
import { Dices, Image as ImageIcon, RotateCcw } from "lucide-react";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/input";
import { Panel, Skeleton } from "@/components/ui/panel";
import { AgentPortrait } from "@/components/ui/portrait";
import { AgentAvatar3D } from "@/components/three/agent-avatar-3d";
import { DEFAULT_FORM, useDraft, slugify } from "@/stores/draft";
import { WizardFooter, useMounted } from "@/components/forge/wizard-shell";
import { FORM_TYPES } from "@/lib/catalog";
import type { FormType } from "@/lib/types";
import { cn } from "@/lib/utils";

const PRESETS = ["#2ee6a8", "#3fd9ff", "#8f7bff", "#e879f9", "#f2c76e", "#ff6b81", "#7dffd4", "#9fb4ff"];

/* tiny geometric glyphs per form type */
function FormGlyph({ type, className }: { type: FormType; className?: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.4, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden>
      {type === "sentinel" && (
        <>
          <polygon points="14,3 24,9 24,19 14,25 4,19 4,9" {...common} />
          <line x1="8" y1="14" x2="20" y2="14" {...common} strokeOpacity={0.5} />
          <circle cx="14" cy="14" r="2.2" fill="currentColor" />
        </>
      )}
      {type === "oracle" && (
        <>
          <polygon points="14,4 22,8.5 22,19.5 14,24 6,19.5 6,8.5" {...common} />
          <circle cx="14" cy="14" r="3.4" {...common} />
          <circle cx="14" cy="14" r="1.2" fill="currentColor" />
        </>
      )}
      {type === "nomad" && (
        <>
          <path d="M9 20 C4 20 4 8 9 8 C14 8 14 20 19 20 C24 20 24 8 19 8 C14 8 14 20 9 20 Z" {...common} />
          <circle cx="14" cy="14" r="1.6" fill="currentColor" />
        </>
      )}
      {type === "warden" && (
        <>
          <circle cx="14" cy="14" r="8" {...common} />
          <rect x="9.5" y="9.5" width="9" height="9" rx="1" transform="rotate(45 14 14)" {...common} />
          <circle cx="14" cy="14" r="1.4" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

export function AppearanceStep() {
  const mounted = useMounted();
  const draft = useDraft((s) => s.draft);
  const updateForm = useDraft((s) => s.updateForm);

  if (!mounted) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        <Skeleton className="h-[460px]" />
        <Skeleton className="h-[460px]" />
      </div>
    );
  }

  const form = draft.form;

  const randomize = () => {
    const types: FormType[] = ["sentinel", "oracle", "nomad", "warden"];
    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
    updateForm({
      type: pick(types),
      primary: pick(PRESETS),
      secondary: pick(PRESETS),
      glow: Math.round((0.35 + Math.random() * 0.6) * 100) / 100,
      speed: Math.round((0.15 + Math.random() * 0.8) * 100) / 100,
      armor: Math.round((0.15 + Math.random() * 0.8) * 100) / 100,
    });
  };

  const reset = () => updateForm({ ...DEFAULT_FORM });

  return (
    <div className="space-y-8">
      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr]">
        {/* ── live 3D vessel ── */}
        <div className="lg:sticky lg:top-28 lg:self-start">
          <div className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-obsidian/80 to-void">
            {/* corner brackets */}
            <div className="pointer-events-none absolute inset-4 z-10">
              <span
                className="absolute left-0 top-0 size-6 border-l border-t"
                style={{ borderColor: form.primary, opacity: 0.7 }}
              />
              <span
                className="absolute right-0 top-0 size-6 border-r border-t"
                style={{ borderColor: form.primary, opacity: 0.7 }}
              />
              <span
                className="absolute bottom-0 left-0 size-6 border-b border-l"
                style={{ borderColor: form.secondary, opacity: 0.7 }}
              />
              <span
                className="absolute bottom-0 right-0 size-6 border-b border-r"
                style={{ borderColor: form.secondary, opacity: 0.7 }}
              />
            </div>
            <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-7 py-5">
              <MicroLabel className="text-accent">living vessel · realtime</MicroLabel>
              <MicroLabel className="!text-[8px]">webgl · procedural</MicroLabel>
            </div>
            <AgentAvatar3D form={form} interactive showFloor className="h-[440px] md:h-[520px]" />
            <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between px-7 py-5">
              <MicroLabel className="!text-[8px]">{form.type} class</MicroLabel>
              <div className="flex items-center gap-3 font-mono text-[10px] text-faint">
                <span>p {form.primary}</span>
                <span>s {form.secondary}</span>
              </div>
            </div>
          </div>
        </div>

        {/* ── configurator ── */}
        <div className="space-y-6">
          <Panel className="p-6">
            <div className="flex items-center justify-between">
              <MicroLabel className="text-accent">form type</MicroLabel>
              <span className="micro !text-[8px]">geometry defines presence</span>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {FORM_TYPES.map((t) => {
                const active = form.type === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateForm({ type: t.id })}
                    className={cn(
                      "group relative rounded-xl border p-4 text-left transition-all duration-200",
                      active
                        ? "border-accent/60 bg-accent/[0.07] shadow-[0_0_28px_-10px_rgba(46,230,168,0.55)]"
                        : "border-line bg-obsidian/50 hover:border-line hover:bg-raised/40"
                    )}
                    aria-pressed={active}
                  >
                    <div className="flex items-center justify-between">
                      <span className={cn("transition-colors", active ? "text-accent" : "text-faint group-hover:text-muted")}>
                        <FormGlyph type={t.id} className="size-7" />
                      </span>
                      {active && <span className="size-1.5 rounded-full bg-accent shadow-[0_0_10px_rgba(46,230,168,0.9)]" />}
                    </div>
                    <div className={cn("mt-3 text-sm font-medium", active ? "text-ink" : "text-muted")}>{t.label}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-faint">{t.blurb}</p>
                  </button>
                );
              })}
            </div>
          </Panel>

          <Panel className="space-y-7 p-6">
            <MicroLabel className="text-accent">aurora tuning</MicroLabel>
            <ColorRow
              label="Primary"
              value={form.primary}
              onChange={(v) => updateForm({ primary: v })}
            />
            <ColorRow
              label="Secondary"
              value={form.secondary}
              onChange={(v) => updateForm({ secondary: v })}
            />
            <div className="space-y-6 border-t border-line pt-6">
              <Slider label="Core glow" value={form.glow} onChange={(v) => updateForm({ glow: v })} format={(v) => `${Math.round(v * 100)}%`} />
              <Slider label="Turntable speed" value={form.speed} onChange={(v) => updateForm({ speed: v })} format={(v) => `${Math.round(v * 100)}%`} />
              <Slider label="Armor density" value={form.armor} onChange={(v) => updateForm({ armor: v })} format={(v) => `${Math.round(v * 100)}%`} />
            </div>
            <div className="flex gap-2.5 border-t border-line pt-6">
              <Button variant="outline" size="sm" icon={<Dices className="size-3.5" />} onClick={randomize} className="flex-1">
                Randomize
              </Button>
              <Button variant="ghost" size="sm" icon={<RotateCcw className="size-3.5" />} onClick={reset} className="flex-1">
                Reset
              </Button>
            </div>
          </Panel>
        </div>
      </div>

      {/* ── thumbnail preview ── */}
      <Panel className="flex flex-col items-start gap-6 p-6 md:flex-row md:items-center">
        <div className="relative size-32 shrink-0 overflow-hidden rounded-xl border border-line bg-void/60">
          <AgentPortrait form={form} seed={draft.identifier || slugify(draft.name) || "forge"} showRarity={draft.rarity} className="absolute inset-0" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <ImageIcon className="size-4 text-accent" />
            <span className="text-sm font-medium text-ink">Listing thumbnail</span>
            <Badge tone="outline">auto-derived</Badge>
          </div>
          <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-muted">
            This 2D sigil is derived from the same form parameters and becomes the agent&apos;s face in
            marketplace listings, collections and chat previews. Recalibrating the vessel above
            regenerates it instantly.
          </p>
        </div>
        <div className="flex shrink-0 gap-2 font-mono text-[10px] text-faint">
          <span className="rounded-md border border-line bg-obsidian/60 px-2 py-1">{form.type}</span>
          <span className="rounded-md border border-line bg-obsidian/60 px-2 py-1">512×512</span>
          <span className="rounded-md border border-line bg-obsidian/60 px-2 py-1">svg</span>
        </div>
      </Panel>

      <WizardFooter />
    </div>
  );
}

export function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between">
        <span className="micro micro-bright">{label}</span>
        <span className="font-mono text-xs text-accent">{value}</span>
      </div>
      <div className="flex items-center gap-2">
        {PRESETS.map((c) => (
          <motion.button
            key={c}
            type="button"
            whileTap={{ scale: 0.85 }}
            onClick={() => onChange(c)}
            aria-label={`${label} ${c}`}
            className={cn(
              "relative size-8 rounded-lg border transition-all duration-200",
              value.toLowerCase() === c.toLowerCase() ? "border-ink/80 ring-2 ring-accent/50" : "border-line hover:border-line"
            )}
            style={{ background: `linear-gradient(140deg, ${c}, ${c}44)` }}
          >
            {value.toLowerCase() === c.toLowerCase() && (
              <span className="absolute inset-0 flex items-center justify-center text-void">
                <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={3.2}>
                  <path d="m5 13 4 4 10-10" />
                </svg>
              </span>
            )}
          </motion.button>
        ))}
        <label
          className="relative ml-1 flex size-8 cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-line transition-colors hover:border-accent/50"
          title="Custom color"
        >
          <span className="absolute inset-0" style={{ background: value, opacity: 0.9 }} />
          <span className="relative font-mono text-[9px] font-bold text-void mix-blend-difference">HEX</span>
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
            aria-label={`${label} custom color`}
          />
        </label>
      </div>
    </div>
  );
}
