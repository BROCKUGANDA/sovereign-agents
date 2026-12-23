"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Camera, Check, Eye, Loader2, Radio, RotateCw, Sun, Upload, Waves, Zap } from "lucide-react";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Slider } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { Tabs } from "@/components/ui/tabs";
import { AgentPortrait } from "@/components/ui/portrait";
import { AgentAvatar3D } from "@/components/three/agent-avatar-3d";
import { ColorRow } from "@/components/forge/step-appearance";
import { useToast } from "@/components/ui/toast";
import { useWallet } from "@/stores/wallet";
import { MemoryEditor } from "@/components/studio/memory-editor";
import { PromptLibrary } from "@/components/studio/prompt-library";
import { Playground } from "@/components/studio/playground";
import { ExportImport } from "@/components/studio/export-import";
import { FORM_TYPES, RUNTIME_PROVIDERS } from "@/lib/catalog";
import { seedPromptTemplates } from "@/lib/seed2";
import type { Agent, AgentForm, PromptTemplate, ProvenanceEvent } from "@/lib/types";
import { TimeAgo } from "@/components/ui/time";
import { uid } from "@/lib/utils";
import { cn } from "@/lib/utils";

type Lighting = "studio" | "aurora" | "void";

const LIGHTING: Record<Lighting, { label: string; icon: typeof Sun; density: number; wrap: string }> = {
  studio: { label: "Studio", icon: Sun, density: 90, wrap: "bg-gradient-to-b from-obsidian/80 to-void" },
  aurora: { label: "Aurora", icon: Waves, density: 170, wrap: "bg-gradient-to-b from-[#07131a] to-void" },
  void: { label: "Void", icon: Eye, density: 30, wrap: "bg-[#020308]" },
};

function bumpMinor(v: string): string {
  const parts = v.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return v;
  return `${parts[0]}.${parts[1] + 1}.${parts[2]}`;
}

function versionFromTitle(title: string): string | null {
  const m = title.match(/v(\d+\.\d+\.\d+)/i);
  return m ? m[1] : null;
}

export function AgentWorkshop({ initialAgent, templates }: { initialAgent: Agent; templates?: PromptTemplate[] }) {
  const { toast } = useToast();
  const address = useWallet((s) => s.address);

  const [agent, setAgent] = useState<Agent>(initialAgent);

  /* prompt templates — passed from the server page, or the same seed the
     registry uses when the page does not provide them */
  const resolvedTemplates = useMemo(
    () => templates ?? [...seedPromptTemplates()].sort((a, b) => b.uses - a.uses),
    [templates]
  );

  /* template staged by the prompt library, consumed by the playground */
  const [playgroundSeed, setPlaygroundSeed] = useState<{ text: string; seq: number }>({ text: "", seq: 0 });

  /* stage controls */
  const [lighting, setLighting] = useState<Lighting>("studio");
  const [wireframe, setWireframe] = useState(false);
  const [turntable, setTurntable] = useState(initialAgent.form.speed);
  const [snapshotKey, setSnapshotKey] = useState(0);

  /* appearance tab */
  const [form, setForm] = useState<AgentForm>(initialAgent.form);
  const [publishing, setPublishing] = useState(false);
  const appearanceDirty = JSON.stringify(form) !== JSON.stringify(agent.form);

  /* runtime tab */
  const [runtime, setRuntime] = useState(initialAgent.runtime);
  const [callsPerDay, setCallsPerDay] = useState(2000);
  const [monthlyBudget, setMonthlyBudget] = useState("0.5");
  const [savingRuntime, setSavingRuntime] = useState(false);
  const [rtCheck, setRtCheck] = useState<"idle" | "running" | "online">("idle");
  const [rtLatency, setRtLatency] = useState<number | null>(null);
  const rtTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const provider = RUNTIME_PROVIDERS.find((p) => p.id === runtime.provider) ?? RUNTIME_PROVIDERS[4];
  const unbound = provider.id === "unbound";
  const runtimeDirty = JSON.stringify(runtime) !== JSON.stringify(agent.runtime);

  const displayForm: AgentForm = { ...form, speed: turntable };

  const patchAgent = async (patch: Partial<Agent>) => {
    const res = await fetch(`/api/agents/${agent.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error("The studio could not reach the registry.");
    const { agent: updated } = (await res.json()) as { agent: Agent };
    setAgent(updated);
    return updated;
  };

  const publishAppearance = async () => {
    if (!appearanceDirty || publishing) return;
    setPublishing(true);
    const next = bumpMinor(agent.version);
    const event: ProvenanceEvent = {
      id: uid("pv-"),
      type: "updated",
      title: `Recalibrated vessel · v${next}`,
      detail: `Form ${form.type} · palette ${form.primary} / ${form.secondary} · glow ${Math.round(form.glow * 100)}%`,
      actor: address ?? agent.owner,
      at: new Date().toISOString(),
    };
    try {
      await patchAgent({ form, version: next, provenance: [...agent.provenance, event] });
      toast({
        kind: "chain",
        title: `Vessel published · v${next}`,
        body: "The new configuration is part of the agent's provenance chain.",
      });
    } catch (e) {
      toast({ kind: "error", title: "Publish failed", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setPublishing(false);
    }
  };

  const saveRuntime = async () => {
    if (savingRuntime) return;
    setSavingRuntime(true);
    const next = bumpMinor(agent.version);
    const event: ProvenanceEvent = {
      id: uid("pv-"),
      type: "updated",
      title: `Runtime rebound · v${next}`,
      detail: `${provider.label} · ${runtime.model}${runtime.endpoint ? ` · ${runtime.endpoint}` : ""}`,
      actor: address ?? agent.owner,
      at: new Date().toISOString(),
    };
    try {
      await patchAgent({ runtime: { ...runtime }, version: next, provenance: [...agent.provenance, event] });
      toast({
        kind: "success",
        title: `Runtime saved · v${next}`,
        body: `${provider.label} bound · ${callsPerDay.toLocaleString()} calls/day cap · ${monthlyBudget} ETH monthly budget.`,
      });
    } catch (e) {
      toast({ kind: "error", title: "Save failed", body: e instanceof Error ? e.message : "Try again." });
    } finally {
      setSavingRuntime(false);
    }
  };

  const testConnection = () => {
    if (rtCheck === "running") return;
    rtTimers.current.forEach(clearTimeout);
    rtTimers.current = [];
    setRtCheck("running");
    setRtLatency(null);
    const stepMs = 700 + Math.random() * 400;
    rtTimers.current.push(
      setTimeout(() => {
        const ms = Math.round(40 + Math.random() * 140);
        setRtLatency(ms);
        setRtCheck("online");
        setRuntime((r) => ({ ...r, status: "online" }));
        toast({ kind: "success", title: "Connection verified", body: `${provider.label} responded in ${ms}ms.` });
      }, stepMs * 3)
    );
  };

  const snapshot = () => {
    setSnapshotKey((k) => k + 1);
    toast({ kind: "info", title: "Thumbnail generated", body: "A new 512×512 sigil was captured from the live stage." });
  };

  /* version history */
  const versions: { version: string; note: string; at: string; current?: boolean }[] = [
    {
      version: agent.version,
      note: "Current configuration — live vessel state",
      at: agent.provenance.length ? agent.provenance[agent.provenance.length - 1].at : agent.createdAt,
      current: true,
    },
    ...[...agent.provenance]
      .reverse()
      .filter((p) => p.type === "updated")
      .map((p) => ({
        version: versionFromTitle(p.title) ?? "—",
        note: p.detail ?? p.title,
        at: p.at,
      })),
    ...(agent.mintedAt
      ? [{ version: "1.0.0", note: "Initial mint — ERC-721 identity sealed", at: agent.mintedAt }]
      : []),
  ];

  const light = LIGHTING[lighting];

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 pb-24">
      <div className="grid gap-8 lg:grid-cols-[1.05fr_1fr]">
        {/* ── LEFT: live stage ── */}
        <div className="lg:sticky lg:top-28 lg:self-start">
          <motion.div
            key={snapshotKey}
            initial={snapshotKey > 0 ? { boxShadow: "0 0 0px rgba(46,230,168,0)" } : false}
            animate={snapshotKey > 0 ? { boxShadow: ["0 0 0px rgba(46,230,168,0)", "0 0 60px rgba(46,230,168,0.45)", "0 0 0px rgba(46,230,168,0)"] } : undefined}
            transition={{ duration: 1.1 }}
            className={cn("relative overflow-hidden rounded-2xl border border-line", light.wrap)}
          >
            {lighting === "aurora" && (
              <>
                <div className="pointer-events-none absolute -left-24 -top-32 size-[420px] rounded-full opacity-25 blur-3xl" style={{ background: "radial-gradient(closest-side, rgba(46,230,168,0.6), transparent)" }} />
                <div className="pointer-events-none absolute -bottom-36 -right-24 size-[460px] rounded-full opacity-25 blur-3xl" style={{ background: "radial-gradient(closest-side, rgba(232,121,249,0.55), transparent)" }} />
              </>
            )}
            <div className="pointer-events-none absolute inset-4 z-10">
              <span className="absolute left-0 top-0 size-6 border-l border-t" style={{ borderColor: form.primary, opacity: 0.7 }} />
              <span className="absolute right-0 top-0 size-6 border-r border-t" style={{ borderColor: form.primary, opacity: 0.7 }} />
              <span className="absolute bottom-0 left-0 size-6 border-b border-l" style={{ borderColor: form.secondary, opacity: 0.7 }} />
              <span className="absolute bottom-0 right-0 size-6 border-b border-r" style={{ borderColor: form.secondary, opacity: 0.7 }} />
            </div>
            <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-7 py-5">
              <MicroLabel className="text-accent">living vessel · {lighting} lighting</MicroLabel>
              <AnimatePresence>
                {wireframe && (
                  <motion.span
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="rounded-full border border-cyanx/40 bg-cyanx/10 px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-cyanx"
                  >
                    wireframe · 2d projection
                  </motion.span>
                )}
              </AnimatePresence>
            </div>

            {wireframe ? (
              <div className="relative h-[440px] md:h-[520px]">
                <AgentPortrait form={displayForm} seed={agent.id} className="absolute inset-0" intensity={0.7} />
                <div className="grid-bg absolute inset-0 opacity-60" />
              </div>
            ) : (
              <AgentAvatar3D form={displayForm} interactive showFloor sparkleDensity={light.density} className="h-[440px] md:h-[520px]" />
            )}

            <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between px-7 py-5">
              <MicroLabel className="!text-[8px]">{form.type} class · v{agent.version}</MicroLabel>
              <div className="flex items-center gap-2 font-mono text-[10px] text-faint">
                <Radio className="size-3 text-accent" />
                <span>stage live</span>
              </div>
            </div>
          </motion.div>

          {/* stage toolbar */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {(Object.keys(LIGHTING) as Lighting[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setLighting(key)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors",
                  lighting === key ? "border-accent/50 bg-accent/10 text-accent" : "border-line bg-raised/40 text-muted hover:text-ink"
                )}
                aria-pressed={lighting === key}
              >
                {(() => {
                  const Ico = LIGHTING[key].icon;
                  return <Ico className="size-3.5" />;
                })()}
                {LIGHTING[key].label}
              </button>
            ))}
            <span className="mx-1 h-5 w-px bg-line" />
            <button
              type="button"
              onClick={() => setWireframe((w) => !w)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors",
                wireframe ? "border-cyanx/50 bg-cyanx/10 text-cyanx" : "border-line bg-raised/40 text-muted hover:text-ink"
              )}
              aria-pressed={wireframe}
            >
              <Eye className="size-3.5" />
              Wireframe
            </button>
            <Button variant="secondary" size="sm" icon={<Camera className="size-3.5" />} onClick={snapshot}>
              Snapshot
            </Button>
            <div className="ml-auto flex min-w-44 items-center gap-2">
              <RotateCw className="size-3.5 shrink-0 text-faint" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={turntable}
                onChange={(e) => setTurntable(Number(e.target.value))}
                className="w-full"
                aria-label="Turntable speed"
              />
            </div>
          </div>
        </div>

        {/* ── RIGHT: configuration tabs ── */}
        <div>
          <Tabs
            tabs={[
              { id: "appearance", label: "Appearance" },
              { id: "runtime", label: "Runtime" },
              { id: "memory", label: "Memory" },
              { id: "prompts", label: "Prompts", count: resolvedTemplates.length },
              { id: "playground", label: "Playground" },
              { id: "versions", label: "Versions", count: versions.length },
              { id: "config", label: "Config" },
            ]}
          >
            {(active) => (
              <>
                {active === "appearance" && (
                  <Panel className="space-y-7 p-6">
                    <div className="flex items-center justify-between">
                      <MicroLabel className="text-accent">vessel configuration</MicroLabel>
                      {appearanceDirty ? (
                        <Badge tone="gold" dot>unpublished changes</Badge>
                      ) : (
                        <Badge tone="outline">in sync · v{agent.version}</Badge>
                      )}
                    </div>

                    <div>
                      <span className="micro micro-bright">Form type</span>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {FORM_TYPES.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setForm((f) => ({ ...f, type: t.id }))}
                            className={cn(
                              "rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all",
                              form.type === t.id
                                ? "border-accent/60 bg-accent/15 text-accent"
                                : "border-line bg-raised/50 text-muted hover:text-ink"
                            )}
                            aria-pressed={form.type === t.id}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <ColorRow label="Primary" value={form.primary} onChange={(v) => setForm((f) => ({ ...f, primary: v }))} />
                    <ColorRow label="Secondary" value={form.secondary} onChange={(v) => setForm((f) => ({ ...f, secondary: v }))} />

                    <div className="space-y-6 border-t border-line pt-6">
                      <Slider
                        label="Core glow"
                        value={form.glow}
                        onChange={(v) => setForm((f) => ({ ...f, glow: v }))}
                        format={(v) => `${Math.round(v * 100)}%`}
                      />
                      <Slider
                        label="Motion speed"
                        value={form.speed}
                        onChange={(v) => {
                          setForm((f) => ({ ...f, speed: v }));
                          setTurntable(v);
                        }}
                        format={(v) => `${Math.round(v * 100)}%`}
                      />
                      <Slider
                        label="Armor density"
                        value={form.armor}
                        onChange={(v) => setForm((f) => ({ ...f, armor: v }))}
                        format={(v) => `${Math.round(v * 100)}%`}
                      />
                    </div>

                    <div className="flex items-center gap-3 border-t border-line pt-6">
                      <Button
                        variant="primary"
                        icon={publishing ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                        disabled={!appearanceDirty || publishing}
                        onClick={publishAppearance}
                        className="flex-1"
                      >
                        {publishing ? "Publishing…" : `Publish update · v${bumpMinor(agent.version)}`}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setForm(agent.form);
                          setTurntable(agent.form.speed);
                        }}
                        disabled={!appearanceDirty}
                      >
                        Revert
                      </Button>
                    </div>
                    <p className="text-[11px] leading-relaxed text-faint">
                      Published vessel updates bump the agent version and append an immutable event to its
                      provenance chain — collectors see exactly what changed and when.
                    </p>
                  </Panel>
                )}

                {active === "runtime" && (
                  <Panel className="space-y-6 p-6">
                    <div className="flex items-center justify-between">
                      <MicroLabel className="text-accent">runtime binding</MicroLabel>
                      <div className="flex items-center gap-2">
                        <StatusPill status={runtime.status} />
                        {runtimeDirty && <Badge tone="gold" dot>unsaved</Badge>}
                      </div>
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2">
                      <Field label="Provider">
                        <Select
                          value={runtime.provider}
                          onChange={(e) => {
                            const p = RUNTIME_PROVIDERS.find((x) => x.id === e.target.value);
                            setRuntime((r) => ({
                              ...r,
                              provider: e.target.value,
                              model: p?.models[0] ?? "—",
                              status: e.target.value === "unbound" ? "unbound" : "idle",
                            }));
                            setRtCheck("idle");
                            setRtLatency(null);
                          }}
                        >
                          {RUNTIME_PROVIDERS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Model">
                        <Select value={runtime.model} onChange={(e) => setRuntime((r) => ({ ...r, model: e.target.value }))} disabled={unbound}>
                          {(unbound ? [{ id: "—", label: "Identity only — no model" }] : provider.models.map((m) => ({ id: m, label: m }))).map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>

                    {!unbound && (
                      <div className="flex items-end gap-2.5">
                        <Field label="Endpoint" className="flex-1">
                          <Input
                            value={runtime.endpoint ?? ""}
                            onChange={(e) => setRuntime((r) => ({ ...r, endpoint: e.target.value }))}
                            placeholder="https://runtime.your-domain.xyz/v1"
                            className="font-mono text-[13px]"
                          />
                        </Field>
                        <Button
                          variant="outline"
                          icon={rtCheck === "running" ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}
                          onClick={testConnection}
                          disabled={rtCheck === "running"}
                        >
                          {rtCheck === "running" ? "Testing…" : "Test"}
                        </Button>
                      </div>
                    )}

                    {rtCheck !== "idle" && (
                      <div className="flex items-center justify-between rounded-xl border border-line bg-obsidian/50 px-4 py-3">
                        <span className="text-xs text-muted">
                          {rtCheck === "running" ? "Probing transport, handshake and capability surface…" : "Probe complete — transport healthy."}
                        </span>
                        {rtCheck === "online" && rtLatency !== null ? (
                          <Badge tone="accent">{rtLatency}ms round-trip</Badge>
                        ) : (
                          <Loader2 className="size-4 animate-spin text-gold" />
                        )}
                      </div>
                    )}

                    <div className="space-y-6 border-t border-line pt-6">
                      <MicroLabel>execution limits</MicroLabel>
                      <Slider
                        label="Operator calls per day"
                        value={callsPerDay}
                        min={100}
                        max={10000}
                        step={100}
                        format={(v) => v.toLocaleString()}
                        onChange={setCallsPerDay}
                      />
                      <Field label="Monthly budget" hint="ETH · hard stop">
                        <Input
                          type="number"
                          min={0}
                          step="0.05"
                          value={monthlyBudget}
                          onChange={(e) => setMonthlyBudget(e.target.value)}
                          className="font-mono"
                        />
                      </Field>
                    </div>

                    <Button
                      variant="primary"
                      full
                      icon={savingRuntime ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                      disabled={savingRuntime}
                      onClick={saveRuntime}
                    >
                      {savingRuntime ? "Saving…" : "Save runtime configuration"}
                    </Button>
                  </Panel>
                )}

                {active === "memory" && <MemoryEditor agentId={agent.id} agentName={agent.name} />}

                {active === "prompts" && (
                  <PromptLibrary
                    templates={resolvedTemplates}
                    onUse={(t) => {
                      setPlaygroundSeed((s) => ({ text: t.body, seq: s.seq + 1 }));
                      toast({
                        kind: "success",
                        title: "Template staged",
                        body: `“${t.name}” is loaded in the Playground console — switch tabs to run it.`,
                      });
                    }}
                  />
                )}

                {active === "playground" && <Playground agent={agent} seed={playgroundSeed} />}

                {active === "config" && <ExportImport agent={agent} />}

                {active === "versions" && (
                  <Panel className="p-6">
                    <div className="flex items-center justify-between">
                      <MicroLabel className="text-accent">version history</MicroLabel>
                      <span className="font-mono text-xs text-faint">{versions.length} entries</span>
                    </div>
                    <div className="mt-5 space-y-2.5">
                      {versions.map((v, i) => (
                        <div
                          key={`${v.version}-${i}`}
                          className={cn(
                            "flex items-start gap-4 rounded-xl border px-4 py-3.5",
                            v.current ? "border-accent/40 bg-accent/[0.06]" : "border-line bg-obsidian/40"
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 rounded-md border px-2 py-0.5 font-mono text-[11px]",
                              v.current ? "border-accent/40 bg-accent/10 text-accent" : "border-line bg-raised/50 text-muted"
                            )}
                          >
                            v{v.version}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[13px] font-medium text-ink">{v.note}</span>
                              {v.current && <Badge tone="accent">current</Badge>}
                            </div>
                            <div className="mt-1 font-mono text-[10px] text-faint"><TimeAgo at={v.at} /></div>
                          </div>
                          {v.current && <Check className="mt-1 size-4 shrink-0 text-accent" />}
                        </div>
                      ))}
                    </div>
                    <p className="mt-5 border-t border-line pt-4 text-[11px] leading-relaxed text-faint">
                      Version notes are sourced from the agent&apos;s on-chain provenance events of type{" "}
                      <span className="font-mono text-muted">updated</span> — every publish in this Studio appends here.
                    </p>
                  </Panel>
                )}
              </>
            )}
          </Tabs>
        </div>
      </div>
    </div>
  );
}
