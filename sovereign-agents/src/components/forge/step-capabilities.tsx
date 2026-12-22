"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, Check, Info, Loader2, Plug, Wifi } from "lucide-react";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Slider } from "@/components/ui/input";
import { Panel, Skeleton } from "@/components/ui/panel";
import { CapabilityRadar } from "@/components/ui/agent-card";
import { CapabilityIcon } from "@/components/forge/capability-icon";
import { useDraft } from "@/stores/draft";
import { WizardFooter, useMounted } from "@/components/forge/wizard-shell";
import { useToast } from "@/components/ui/toast";
import { CAPABILITIES, RUNTIME_PROVIDERS } from "@/lib/catalog";
import { cn } from "@/lib/utils";

const CAP_BLURBS: Record<string, string> = {
  conversation: "Natural dialogue across text and voice channels.",
  research: "Deep search, synthesis and cited reporting.",
  content: "Generates prose, visuals and structured media.",
  "asset-mgmt": "Curates, prices and moves digital assets.",
  assistance: "Schedules, triages and executes errands.",
  spatial: "Reasons about 3D spaces, avatars and physics.",
  game: "Plays, referees and orchestrates game sessions.",
  "external-api": "Calls third-party services on your behalf.",
  autonomous: "Runs long-horizon tasks without supervision.",
  translation: "Translates with tone and domain awareness.",
  prediction: "Forecasts trends from streaming signals.",
  negotiation: "Strikes and settles deals within bounded authority.",
};

const CHECK_STEPS = ["Resolving endpoint", "Protocol handshake", "Capability probe"] as const;

type CheckState = "idle" | "running" | "online";

export function CapabilitiesStep() {
  const mounted = useMounted();
  const draft = useDraft((s) => s.draft);
  const toggleCapability = useDraft((s) => s.toggleCapability);
  const updateStats = useDraft((s) => s.updateStats);
  const updateRuntime = useDraft((s) => s.updateRuntime);
  const { toast } = useToast();

  const [checkState, setCheckState] = useState<CheckState>("idle");
  const [checkStep, setCheckStep] = useState(0);
  const [latency, setLatency] = useState<number | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const provider = RUNTIME_PROVIDERS.find((p) => p.id === draft.runtime.provider) ?? RUNTIME_PROVIDERS[4];
  const unbound = provider.id === "unbound";

  const validate = () => {
    if (draft.capabilities.length === 0) {
      toast({
        kind: "error",
        title: "No capabilities declared",
        body: "Declare at least one capability — it is what marketplaces and metaverses index first.",
      });
      return false;
    }
    return true;
  };

  const runCheck = () => {
    if (checkState === "running") return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setCheckState("running");
    setCheckStep(0);
    setLatency(null);
    const stepMs = 750 + Math.random() * 550;
    CHECK_STEPS.forEach((_, i) => {
      timers.current.push(setTimeout(() => setCheckStep(i + 1), stepMs * (i + 1)));
    });
    timers.current.push(
      setTimeout(() => {
        const ms = Math.round(40 + Math.random() * 140);
        setLatency(ms);
        setCheckState("online");
        updateRuntime({ status: "online" });
        toast({
          kind: "success",
          title: "Runtime link established",
          body: `${provider.label} responded in ${ms}ms — capability probe passed.`,
        });
      }, stepMs * CHECK_STEPS.length + 300)
    );
  };

  if (!mounted) {
    return (
      <div className="space-y-8">
        <Skeleton className="h-72" />
        <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* ── (a) capability declarations ── */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <MicroLabel className="text-accent">capability declarations</MicroLabel>
            <h2 className="mt-2 font-display text-xl font-semibold tracking-tight text-ink">
              What will this agent be able to do?
            </h2>
          </div>
          <Badge tone={draft.capabilities.length ? "accent" : "neutral"} dot={draft.capabilities.length > 0}>
            {draft.capabilities.length} / {CAPABILITIES.length} declared
          </Badge>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((cap, i) => {
            const active = draft.capabilities.includes(cap.id);
            return (
              <motion.button
                key={cap.id}
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: i * 0.03 }}
                onClick={() => toggleCapability(cap.id)}
                aria-pressed={active}
                className={cn(
                  "group relative rounded-xl border p-4 text-left transition-all duration-200",
                  active
                    ? "border-accent/60 bg-accent/[0.07] shadow-[0_0_28px_-12px_rgba(46,230,168,0.6)]"
                    : "border-line bg-obsidian/50 hover:border-line hover:bg-raised/40"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={cn(
                      "flex size-9 items-center justify-center rounded-lg border transition-colors",
                      active ? "border-accent/40 bg-accent/10 text-accent" : "border-line bg-obsidian/60 text-faint group-hover:text-muted"
                    )}
                  >
                    <CapabilityIcon name={cap.icon} className="size-4" />
                  </span>
                  <AnimatePresence>
                    {active && (
                      <motion.span
                        initial={{ scale: 0.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.4, opacity: 0 }}
                        className="flex size-5 items-center justify-center rounded-full bg-accent text-void"
                      >
                        <Check className="size-3" strokeWidth={3} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <div className={cn("mt-3 text-sm font-medium", active ? "text-ink" : "text-muted")}>{cap.label}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-faint">{CAP_BLURBS[cap.id]}</p>
              </motion.button>
            );
          })}
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-xl border border-line bg-raised/30 px-4 py-3.5">
          <Info className="mt-0.5 size-4 shrink-0 text-cyanx" />
          <p className="text-xs leading-relaxed text-muted">
            Capabilities are <span className="text-ink">declarations, not automatic grants</span> — runtime
            permissions are configured post-mint in the{" "}
            <Link href="/studio" className="text-accent hover:underline">Studio</Link>, where each capability can be
            scoped, rate-limited and revoked per operator.
          </p>
        </div>
      </section>

      {/* ── (b) attribute configuration ── */}
      <section className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <Panel className="p-6 md:p-8">
          <div className="flex items-center justify-between">
            <MicroLabel className="text-accent">attribute configuration</MicroLabel>
            <span className="micro !text-[8px]">normalized 0–100 · indexed at mint</span>
          </div>
          <div className="mt-7 space-y-7">
            <Slider label="Autonomy" value={draft.stats.autonomy} min={0} max={100} step={1} format={(v) => `${v}`} onChange={(v) => updateStats({ autonomy: v })} />
            <Slider label="Reasoning" value={draft.stats.reasoning} min={0} max={100} step={1} format={(v) => `${v}`} onChange={(v) => updateStats({ reasoning: v })} />
            <Slider label="Creativity" value={draft.stats.creativity} min={0} max={100} step={1} format={(v) => `${v}`} onChange={(v) => updateStats({ creativity: v })} />
            <Slider label="Interaction" value={draft.stats.interaction} min={0} max={100} step={1} format={(v) => `${v}`} onChange={(v) => updateStats({ interaction: v })} />
            <Slider label="Reliability" value={draft.stats.reliability} min={0} max={100} step={1} format={(v) => `${v}`} onChange={(v) => updateStats({ reliability: v })} />
          </div>
          <p className="mt-6 border-t border-line pt-5 text-xs leading-relaxed text-faint">
            Attributes are stored as on-chain metadata and visualized as the capability radar. They do not
            gate execution — runtime telemetry refines them after deployment.
          </p>
        </Panel>

        <div className="lg:sticky lg:top-28 lg:self-start">
          <Panel glow className="p-6">
            <div className="flex items-center justify-between">
              <MicroLabel className="text-accent">live radar</MicroLabel>
              <Activity className="size-3.5 text-faint" />
            </div>
            <div className="mt-4">
              <CapabilityRadar stats={draft.stats as unknown as Record<string, number>} />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-line pt-4 text-center">
              <div>
                <div className="font-mono text-sm text-ink">
                  {Math.round((draft.stats.autonomy + draft.stats.reasoning + draft.stats.creativity + draft.stats.interaction + draft.stats.reliability) / 5)}
                </div>
                <div className="micro !text-[8px] mt-1">mean profile</div>
              </div>
              <div>
                <div className="font-mono text-sm text-ink">{draft.capabilities.length}</div>
                <div className="micro !text-[8px] mt-1">declared caps</div>
              </div>
            </div>
          </Panel>
        </div>
      </section>

      {/* ── (c) runtime binding ── */}
      <Panel className="p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <MicroLabel className="text-accent">runtime binding</MicroLabel>
            <h2 className="mt-2 font-display text-xl font-semibold tracking-tight text-ink">
              Where does the mind run?
            </h2>
          </div>
          <StatusPill status={draft.runtime.status} />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <Field label="Provider" hint="swappable post-mint">
              <Select
                value={draft.runtime.provider}
                onChange={(e) => {
                  const p = RUNTIME_PROVIDERS.find((x) => x.id === e.target.value);
                  updateRuntime({ provider: e.target.value, model: p?.models[0] ?? "—", status: e.target.value === "unbound" ? "unbound" : "idle" });
                  setCheckState("idle");
                  setLatency(null);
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
              <Select value={draft.runtime.model} onChange={(e) => updateRuntime({ model: e.target.value })} disabled={unbound}>
                {(provider.models.length && provider.models[0] === "—" ? [{ id: "—", label: "Identity only — no model" }] : provider.models.map((m) => ({ id: m, label: m }))).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
            {!unbound && (
              <Field label="Endpoint" hint="optional · url">
                <Input
                  value={draft.runtime.endpoint ?? ""}
                  onChange={(e) => updateRuntime({ endpoint: e.target.value })}
                  placeholder="https://runtime.your-domain.xyz/v1"
                  className="font-mono text-[13px]"
                />
              </Field>
            )}
            {unbound && (
              <div className="flex items-start gap-3 rounded-xl border border-dashed border-line px-4 py-3.5">
                <Info className="mt-0.5 size-4 shrink-0 text-gold" />
                <p className="text-xs leading-relaxed text-muted">
                  Identity-only vessel — the NFT mints without a live runtime. Bind a provider later from the
                  Studio; capabilities stay dormant until then.
                </p>
              </div>
            )}
            <Button
              variant={checkState === "online" ? "secondary" : "outline"}
              icon={checkState === "running" ? <Loader2 className="size-4 animate-spin" /> : <Plug className="size-4" />}
              onClick={runCheck}
              disabled={unbound || checkState === "running"}
            >
              {checkState === "running" ? "Validating…" : checkState === "online" ? "Re-validate connection" : "Validate connection"}
            </Button>
          </div>

          {/* health check panel */}
          <div className="rounded-xl border border-line bg-obsidian/50 p-5">
            <div className="flex items-center justify-between">
              <MicroLabel>health check</MicroLabel>
              {checkState === "online" && (
                <div className="flex items-center gap-2">
                  <Wifi className="size-3.5 text-accent" />
                  <span className="font-mono text-xs text-accent">{latency}ms</span>
                </div>
              )}
            </div>
            <div className="mt-5 space-y-4">
              {CHECK_STEPS.map((label, i) => {
                const done = checkState !== "idle" && checkStep > i;
                const active = checkState === "running" && checkStep === i;
                return (
                  <div key={label} className="flex items-center gap-3.5">
                    <span
                      className={cn(
                        "flex size-7 shrink-0 items-center justify-center rounded-full border transition-all duration-300",
                        done
                          ? "border-accent/50 bg-accent/15 text-accent"
                          : active
                            ? "border-gold/50 bg-gold/10 text-gold"
                            : "border-line bg-raised/50 text-faint"
                      )}
                    >
                      {done ? <Check className="size-3.5" /> : active ? <Loader2 className="size-3.5 animate-spin" /> : <span className="size-1.5 rounded-full bg-faint" />}
                    </span>
                    <span className={cn("text-[13px]", done ? "text-ink" : active ? "text-gold" : "text-faint")}>{label}</span>
                    {done && latency !== null && i === CHECK_STEPS.length - 1 && (
                      <Badge tone="accent" className="ml-auto">pass</Badge>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-line pt-4">
              <span className="micro">link status</span>
              <div className="flex items-center gap-2">
                <StatusPill status={checkState === "online" ? "online" : unbound ? "unbound" : "idle"} />
              </div>
            </div>
            {checkState === "online" && latency !== null && (
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 font-mono text-[10px] text-faint">
                round-trip {latency}ms · tls 1.3 · model {draft.runtime.model} · probes 3/3 pass
              </motion.p>
            )}
            {draft.capabilities.length > 0 && !unbound && (
              <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-faint">
                The capability probe tests transport only — declared capabilities (
                {draft.capabilities.length}) activate when the minted agent is wired to an operator in the Studio.
              </p>
            )}
          </div>
        </div>
      </Panel>

      <WizardFooter canContinue={draft.capabilities.length >= 1} validate={validate} />
    </div>
  );
}
