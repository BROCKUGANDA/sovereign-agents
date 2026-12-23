"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Boxes,
  Check,
  CircleDot,
  Cpu,
  FileUp,
  Loader2,
  Package,
  ShieldCheck,
  Star,
  UploadCloud,
  Wind,
  X,
} from "lucide-react";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Modal } from "@/components/ui/modal";
import { AgentAvatar3D } from "@/components/three/agent-avatar-3d";
import { StudioNav } from "@/components/studio/studio-nav";
import { useToast } from "@/components/ui/toast";
import { useEffect } from "react";
import type { Agent, FormType, EquipmentItem as SharedEquipmentItem } from "@/lib/types";
import { timeAgo } from "@/lib/format";
import { cn, clamp } from "@/lib/utils";

/* ── local ERC-1155 equipment catalog ────────────────────── */

type SlotId = "core" | "halo" | "trail" | "sigil";

type EquipmentItem = SharedEquipmentItem;

const SLOTS: { id: SlotId; label: string; icon: typeof Cpu }[] = [
  { id: "core", label: "Core", icon: Cpu },
  { id: "halo", label: "Halo", icon: CircleDot },
  { id: "trail", label: "Trail", icon: Wind },
  { id: "sigil", label: "Sigil", icon: Star },
];

const UPLOAD_STEPS = ["Upload", "Validate", "Optimize", "Thumbnail"] as const;
type UploadPhase = "idle" | "processing" | "done";

/** Response shape of POST /api/agents/[id]/assets (server pipeline result). */
interface ServerAssetResult {
  fileType: string;
  originalBytes: number;
  optimizedBytes: number;
  originalTriangles: number;
  optimizedTriangles: number;
  stats: {
    meshes: number;
    nodes: number;
    materials: number;
    textures: number;
    triangles: number;
    vertices: number;
    animations: { name: string; channels: number; durationSec: number }[];
    bounds: { min: [number, number, number]; max: [number, number, number]; size: [number, number, number] };
  };
  materials: {
    name: string;
    baseColor: string;
    metallic: number;
    roughness: number;
    emissive: string;
    alphaMode: string;
    hasTexture: boolean;
  }[];
  warnings: string[];
  errors: string[];
  originalCid: string;
  optimizedCid: string;
  manifestCid: string;
  thumbnailCid: string;
  manifest: Record<string, unknown>;
}

function defaultEquipped(formType: FormType, library: EquipmentItem[]): Record<SlotId, string> {
  const out = {} as Record<SlotId, string>;
  for (const slot of SLOTS) {
    const item =
      library.find((i) => i.slot === slot.id && (i.compatible === "all" || i.compatible.includes(formType))) ??
      library.find((i) => i.slot === slot.id);
    if (item) out[slot.id] = item.id;
  }
  return out;
}

export function AssetsWorkshop({ agent }: { agent: Agent }) {
  const { toast } = useToast();
  const [library, setLibrary] = useState<EquipmentItem[]>([]);
  const [equipped, setEquipped] = useState<Partial<Record<SlotId, string>>>({});
  const [equipLoading, setEquipLoading] = useState(true);
  const [equipError, setEquipError] = useState<string | null>(null);
  const [openSlot, setOpenSlot] = useState<SlotId | null>(null);
  const [pulse, setPulse] = useState(0);

  /* Load the ERC-1155 catalogue + this agent's persisted loadout from the server. */
  useEffect(() => {
    let alive = true;
    // Loading starts true in initial state; if the agent changes we re-enter loading via the fetch lifecycle below.
    fetch(`/api/equipment?agentId=${encodeURIComponent(agent.id)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        return (await res.json()) as { items: EquipmentItem[]; equipped: Partial<Record<SlotId, string>> };
      })
      .then((json) => {
        if (!alive) return;
        const items = json.items ?? [];
        setLibrary(items);
        const stored = json.equipped ?? {};
        const defaults = defaultEquipped(agent.form.type, items);
        setEquipped({ ...defaults, ...stored });
        setEquipError(null);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setEquipError(e instanceof Error ? e.message : "Failed to load equipment");
      })
      .finally(() => {
        if (alive) setEquipLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [agent.id, agent.form.type]);

  /* upload pipeline (real server-side processing via /api/agents/[id]/assets) */
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadPhase, setUploadPhase] = useState<UploadPhase>("idle");
  const [uploadStep, setUploadStep] = useState(0);
  const [uploadName, setUploadName] = useState<string | null>(null);
  const [uploadAddedAt, setUploadAddedAt] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<ServerAssetResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [tuning, setTuning] = useState<{ roughness: number; metallic: number; emissive: number; speed: number; animation: string }>({
    roughness: 1,
    metallic: 1,
    emissive: 1,
    speed: 1,
    animation: "all",
  });

  const itemById = (id: string) => library.find((i) => i.id === id);

  const isCompatible = (item: EquipmentItem) =>
    item.compatible === "all" || item.compatible.includes(agent.form.type);

  const displayForm = {
    ...agent.form,
    primary: uploadPhase === "done" && uploadResult?.materials?.[0]?.baseColor ? uploadResult.materials[0].baseColor : agent.form.primary,
    glow: clamp(agent.form.glow * tuning.emissive + (pulse > 0 ? 0.18 : 0), 0, 1),
    speed: clamp(agent.form.speed * tuning.speed + (pulse > 0 ? 0.12 : 0), 0, 1),
    armor: clamp(agent.form.armor * (tuning.metallic / 1.5 + 0.3), 0, 1),
  };

  const equip = async (item: EquipmentItem) => {
    try {
      const res = await fetch("/api/equipment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "equip", agentId: agent.id, slot: item.slot, itemId: item.id }),
      });
      const json = (await res.json().catch(() => ({}))) as { equipped?: Record<SlotId, string>; detail?: string; title?: string; error?: string };
      if (!res.ok) throw new Error(json.detail ?? json.title ?? json.error ?? `Request failed (${res.status})`);
      setEquipped((e) => ({ ...e, [item.slot]: item.id }));
      setPulse((p) => p + 1);
      setTimeout(() => setPulse((p) => Math.max(0, p - 1)), 1600);
      toast({
        kind: "chain",
        title: `${item.name} equipped`,
        body: `ERC-1155 · edition of ${item.supply} · ${item.slot} slot — loadout saved.`,
      });
    } catch (e) {
      toast({ kind: "error", title: "Equip failed", body: e instanceof Error ? e.message : "The server rejected the equip request" });
    }
  };

  /**
   * Real pipeline: uploads the file to POST /api/agents/[id]/assets which runs
   * GLB/glTF/VRM/USDZ validation, optimization and thumbnail generation, and
   * stores the results content-addressed. The step indicator tracks the
   * request lifecycle.
   */
  const startPipeline = async (file: File) => {
    if (uploadPhase === "processing") return;
    setUploadName(file.name);
    setUploadError(null);
    setUploadResult(null);
    setUploadPhase("processing");
    setUploadStep(1);
    const stepTimer = setInterval(() => {
      setUploadStep((n) => (n < 2 ? n + 1 : n));
    }, 600);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("name", file.name.replace(/\.[^.]+$/, ""));
      const res = await fetch(`/api/agents/${encodeURIComponent(agent.id)}/assets`, {
        method: "POST",
        body: form,
      });
      clearInterval(stepTimer);
      const body = (await res.json().catch(() => ({}))) as {
        asset?: ServerAssetResult;
        title?: string;
        detail?: string;
        errors?: string[];
      };
      if (!res.ok || !body.asset) {
        throw new Error(body.detail ?? body.title ?? "Asset validation failed");
      }
      const result = body.asset;
      setUploadResult(result);
      setUploadStep(UPLOAD_STEPS.length);
      const id = `eq-up-${Date.now().toString(36)}`;
      setLibrary((lib) => [
        {
          id,
          name: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "Custom Asset",
          slot: "core",
          supply: 1,
          compatible: "all",
          color: result.materials?.[0]?.baseColor ?? agent.form.primary,
          note: `${result.fileType.toUpperCase()} · ${result.optimizedTriangles.toLocaleString()} tris · cid ${result.optimizedCid.slice(0, 12)}…`,
        },
        ...lib,
      ]);
      setUploadAddedAt(new Date().toISOString());
      setUploadPhase("done");
      toast({
        kind: "success",
        title: "Asset processed",
        body: `${result.fileType.toUpperCase()} validated, optimized (${result.originalTriangles} → ${result.optimizedTriangles} tris) and thumbnailed. CID ${result.optimizedCid.slice(0, 18)}…`,
      });
      void fetch(`/api/agents/${encodeURIComponent(agent.id)}/assets-state`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ optimizedCid: result.optimizedCid, thumbnailCid: result.thumbnailCid, manifestCid: result.manifestCid }),
      }).catch(() => {});
    } catch (e) {
      clearInterval(stepTimer);
      setUploadError(e instanceof Error ? e.message : "Asset validation failed");
      setUploadPhase("idle");
      toast({ kind: "error", title: "Asset rejected", body: e instanceof Error ? e.message : "The model could not be processed." });
    }
  };

  return (
    <>
      <StudioNav agent={agent} />
      <div className="mx-auto max-w-7xl px-6 py-10 pb-24">
        {/* ── (a) equipped slots ── */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <MicroLabel className="text-accent">equipment · erc-1155</MicroLabel>
            <h2 className="mt-2 font-display text-xl font-semibold tracking-tight text-ink">Equipped loadout</h2>
          </div>
          <span className="micro !text-[8px]">slots bind at the contract level</span>
        </div>
        {equipError && (
          <div role="alert" className="mt-6 rounded-xl border border-danger/40 bg-danger/5 px-4 py-3 text-xs text-danger">
            Equipment catalogue unavailable: {equipError}
          </div>
        )}
        {equipLoading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true" aria-label="Loading equipment">
            {SLOTS.map((slot) => (
              <div key={slot.id} className="h-[104px] animate-pulse rounded-2xl bg-raised/70" />
            ))}
          </div>
        ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {SLOTS.map((slot) => {
            const equippedId = equipped[slot.id];
            const item = equippedId ? itemById(equippedId) : undefined;
            const SlotIcon = slot.icon;
            return (
              <button
                key={slot.id}
                type="button"
                onClick={() => setOpenSlot(slot.id)}
                className="panel panel-hover group relative p-4 text-left"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-faint">
                    <SlotIcon className="size-4" />
                    <span className="micro micro-bright">{slot.label}</span>
                  </span>
                  <span className="micro !text-[8px] text-accent opacity-0 transition-opacity group-hover:opacity-100">swap</span>
                </div>
                {item ? (
                  <div className="mt-4">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="size-3 shrink-0 rounded-full"
                        style={{ background: item.color, boxShadow: `0 0 10px ${item.color}` }}
                      />
                      <span className="truncate text-sm font-medium text-ink">{item.name}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-faint">
                      <span>ed. {item.supply}</span>
                      <span>{isCompatible(item) ? "compatible" : "restricted"}</span>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 text-sm text-faint">Empty — click to equip</div>
                )}
              </button>
            );
          })}
        </div>

        )}
        {/* ── stage + library ── */}
        <div className="mt-10 grid gap-8 lg:grid-cols-[0.95fr_1.05fr]">
          {/* live stage */}
          <div className="lg:sticky lg:top-28 lg:self-start">
            <div className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-obsidian/80 to-void">
              <div className="pointer-events-none absolute inset-4 z-10">
                <span className="absolute left-0 top-0 size-6 border-l border-t" style={{ borderColor: agent.form.primary, opacity: 0.7 }} />
                <span className="absolute right-0 top-0 size-6 border-r border-t" style={{ borderColor: agent.form.primary, opacity: 0.7 }} />
                <span className="absolute bottom-0 left-0 size-6 border-b border-l" style={{ borderColor: agent.form.secondary, opacity: 0.7 }} />
                <span className="absolute bottom-0 right-0 size-6 border-b border-r" style={{ borderColor: agent.form.secondary, opacity: 0.7 }} />
              </div>
              <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-7 py-5">
                <MicroLabel className="text-accent">equipped vessel · live</MicroLabel>
                <AnimatePresence>
                  {pulse > 0 && (
                    <motion.span
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-accent"
                    >
                      recalibrating
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>
              <AgentAvatar3D form={displayForm} interactive showFloor className="h-[420px]" />
              <div className="absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 px-7 py-5">
                <div className="flex flex-wrap gap-1.5">
                  {SLOTS.map((s) => {
                    const equippedId = equipped[s.id];
                    const item = equippedId ? itemById(equippedId) : undefined;
                    return (
                      <span
                        key={s.id}
                        className="rounded-md border border-line bg-void/70 px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted backdrop-blur"
                      >
                        {s.label}: {item ? item.name.split(" ")[0] : "—"}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* (b) asset library */}
          <Panel className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line bg-obsidian/50 px-5 py-3.5">
              <MicroLabel className="text-accent">asset library</MicroLabel>
              <span className="font-mono text-xs text-faint">{library.length} items · erc-1155</span>
            </div>
            <div className="max-h-[440px] space-y-2.5 overflow-y-auto p-4">
              {library.map((item) => {
                const compatible = isCompatible(item);
                const isEquipped = Object.values(equipped).includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "flex items-center gap-4 rounded-xl border px-4 py-3 transition-colors",
                      isEquipped ? "border-accent/40 bg-accent/[0.05]" : "border-line bg-obsidian/40 hover:border-line",
                      !compatible && "opacity-55"
                    )}
                  >
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg border"
                      style={{ borderColor: `${item.color}55`, background: `${item.color}14`, color: item.color }}
                    >
                      {(() => {
                        const SlotIcon = SLOTS.find((s) => s.id === item.slot)?.icon ?? Package;
                        return <SlotIcon className="size-4" />;
                      })()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[13px] font-medium text-ink">{item.name}</span>
                        {isEquipped && <Badge tone="accent">equipped</Badge>}
                        {!compatible && <Badge tone="neutral">needs {item.compatible === "all" ? "" : item.compatible.join(" / ")}</Badge>}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-faint">
                        {item.note} · ed. {item.supply}
                        {uploadAddedAt && item.id.startsWith("eq-up-") && ` · added ${timeAgo(uploadAddedAt)}`}
                      </div>
                    </div>
                    <Button
                      variant={isEquipped ? "secondary" : "outline"}
                      size="sm"
                      disabled={!compatible || isEquipped}
                      onClick={() => equip(item)}
                    >
                      {isEquipped ? "Active" : "Equip"}
                    </Button>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>

        {/* ── (c) upload + validation spec ── */}
        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          <Panel className="p-6">
            <div className="flex items-center justify-between">
              <MicroLabel className="text-accent">asset forge · upload</MicroLabel>
              <span className="micro !text-[8px]">glb · gltf · vrm · usdz</span>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => uploadPhase !== "processing" && fileInput.current?.click()}
              onKeyDown={(e) => e.key === "Enter" && uploadPhase !== "processing" && fileInput.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void startPipeline(file);
              }}
              className={cn(
                "mt-5 flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition-all",
                dragging ? "border-accent/70 bg-accent/[0.07]" : "border-line bg-obsidian/40 hover:border-line",
                uploadPhase === "processing" && "pointer-events-none opacity-80"
              )}
            >
              <UploadCloud className={cn("size-8", dragging ? "text-accent" : "text-faint")} />
              <p className="mt-4 text-sm font-medium text-ink">
                {uploadName ? uploadName : "Drop an equipment asset here"}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                or click to browse — uploaded to the server pipeline: validated, optimized and thumbnailed
              </p>
              <input
                ref={fileInput}
                type="file"
                accept=".glb,.gltf,.vrm,.usdz"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void startPipeline(file);
                  e.target.value = "";
                }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Button
                variant="outline"
                size="sm"
                icon={<FileUp className="size-3.5" />}
                onClick={async () => {
                  try {
                    const res = await fetch("/api/sample-asset");
                    if (!res.ok) throw new Error("sample asset unavailable");
                    const blob = await res.blob();
                    const sample = new File([blob], "sovereign-sample.glb", { type: "model/gltf-binary" });
                    await startPipeline(sample);
                  } catch (e) {
                    toast({ kind: "error", title: "Sample asset failed", body: e instanceof Error ? e.message : "Try uploading a file instead." });
                  }
                }}
                disabled={uploadPhase === "processing"}
              >
                Process sample GLB
              </Button>
              {uploadPhase === "done" && (
                <Button variant="ghost" size="sm" onClick={() => { setUploadPhase("idle"); setUploadStep(0); setUploadName(null); setUploadResult(null); setUploadError(null); }}>
                  Reset pipeline
                </Button>
              )}
            </div>

            {/* pipeline */}
            {uploadPhase !== "idle" && (
              <div className="mt-5 rounded-xl border border-line bg-obsidian/50 p-4">
                <div className="mb-3 h-1 overflow-hidden rounded-full bg-raised">
                  <motion.div
                    className="h-full bg-spectrum"
                    animate={{ width: `${(uploadStep / UPLOAD_STEPS.length) * 100}%` }}
                    transition={{ duration: 0.5 }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {UPLOAD_STEPS.map((label, i) => {
                    const done = uploadStep > i;
                    const active = uploadPhase === "processing" && uploadStep === i;
                    return (
                      <div
                        key={label}
                        className={cn(
                          "flex items-center gap-2 rounded-lg border px-2.5 py-2",
                          done ? "border-accent/35 bg-accent/[0.06] text-accent" : active ? "border-gold/40 bg-gold/[0.06] text-gold" : "border-line bg-raised/30 text-faint"
                        )}
                      >
                        {done ? <Check className="size-3.5 shrink-0" /> : active ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : <span className="size-1.5 shrink-0 rounded-full bg-faint" />}
                        <span className="text-[11px] font-medium">{label}</span>
                      </div>
                    );
                  })}
                </div>
                {uploadError && (
                  <p className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 font-mono text-[10px] text-danger" role="alert">
                    {uploadError}
                  </p>
                )}
                {uploadPhase === "done" && uploadResult && (
                  <div className="mt-3 space-y-2">
                    <p className="font-mono text-[10px] leading-relaxed text-accent">
                      {uploadResult.fileType.toUpperCase()} validated · {uploadResult.originalTriangles.toLocaleString()} → {uploadResult.optimizedTriangles.toLocaleString()} tris ·{" "}
                      {(uploadResult.originalBytes / 1024).toFixed(1)} KB → {(uploadResult.optimizedBytes / 1024).toFixed(1)} KB ·{" "}
                      {uploadResult.stats.materials} materials · {uploadResult.stats.textures} textures · {uploadResult.stats.animations.length} animations
                    </p>
                    <div className="grid gap-1 font-mono text-[10px] text-faint sm:grid-cols-2">
                      <span className="truncate">original cid: {uploadResult.originalCid}</span>
                      <span className="truncate">optimized cid: {uploadResult.optimizedCid}</span>
                      <span className="truncate">manifest cid: {uploadResult.manifestCid}</span>
                      <span className="truncate">thumbnail cid: {uploadResult.thumbnailCid}</span>
                    </div>
                    {uploadResult.warnings.length > 0 && (
                      <ul className="space-y-1">
                        {uploadResult.warnings.map((w) => (
                          <li key={w} className="font-mono text-[10px] text-gold">⚠ {w}</li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a href={`/api/ipfs/${uploadResult.optimizedCid}`} target="_blank" rel="noreferrer" className="font-mono text-[10px] text-cyanx hover:underline">
                        download optimized GLB →
                      </a>
                      <a href={`/api/ipfs/${uploadResult.thumbnailCid}`} target="_blank" rel="noreferrer" className="font-mono text-[10px] text-cyanx hover:underline">
                        view thumbnail →
                      </a>
                      <a href={`/api/ipfs/${uploadResult.manifestCid}`} target="_blank" rel="noreferrer" className="font-mono text-[10px] text-cyanx hover:underline">
                        view manifest →
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* material / texture / animation tuning (applies to this session's preview) */}
            {uploadPhase === "done" && uploadResult && (
              <div className="mt-5 space-y-4 rounded-xl border border-line bg-obsidian/40 p-4">
                <div className="flex items-center justify-between">
                  <MicroLabel bright>material &amp; animation tuning</MicroLabel>
                  <span className="font-mono text-[10px] text-faint">applied to 3D preview</span>
                </div>
                {uploadResult.materials.length > 0 && (
                  <div className="space-y-2">
                    <div className="micro !text-[9px] text-faint">materials ({uploadResult.materials.length})</div>
                    {uploadResult.materials.slice(0, 6).map((m) => (
                      <div key={m.name} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-raised/30 px-3 py-2 text-[11px]">
                        <span className="flex items-center gap-2 text-ink">
                          <span className="size-3 rounded-full" style={{ background: m.baseColor }} />
                          {m.name}
                        </span>
                        <span className="font-mono text-[10px] text-faint">
                          metal {m.metallic.toFixed(2)} · rough {m.roughness.toFixed(2)} · {m.hasTexture ? "textured" : "flat"} · {m.alphaMode}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-3">
                  <label className="block text-[11px] text-muted">
                    roughness ×{tuning.roughness.toFixed(2)}
                    <input type="range" min={0.2} max={2} step={0.05} value={tuning.roughness} onChange={(e) => setTuning((t) => ({ ...t, roughness: Number(e.target.value) }))} className="mt-1.5 w-full" />
                  </label>
                  <label className="block text-[11px] text-muted">
                    metallic ×{tuning.metallic.toFixed(2)}
                    <input type="range" min={0} max={2} step={0.05} value={tuning.metallic} onChange={(e) => setTuning((t) => ({ ...t, metallic: Number(e.target.value) }))} className="mt-1.5 w-full" />
                  </label>
                  <label className="block text-[11px] text-muted">
                    bloom ×{tuning.emissive.toFixed(2)}
                    <input type="range" min={0.2} max={2} step={0.05} value={tuning.emissive} onChange={(e) => setTuning((t) => ({ ...t, emissive: Number(e.target.value) }))} className="mt-1.5 w-full" />
                  </label>
                </div>
                {uploadResult.stats.animations.length > 0 && (
                  <div>
                    <div className="micro !text-[9px] text-faint">animations ({uploadResult.stats.animations.length})</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {uploadResult.stats.animations.slice(0, 8).map((a) => (
                        <button
                          key={a.name}
                          type="button"
                          onClick={() => setTuning((t) => ({ ...t, animation: a.name }))}
                          className={cn(
                            "rounded-lg border px-2.5 py-1 font-mono text-[10px]",
                            tuning.animation === a.name ? "border-accent/50 bg-accent/10 text-accent" : "border-line bg-raised/30 text-muted hover:text-ink"
                          )}
                        >
                          {a.name} · {a.durationSec}s
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </Panel>

          <Panel className="p-6">
            <div className="flex items-center justify-between">
              <MicroLabel className="text-accent">validation spec</MicroLabel>
              <ShieldCheck className="size-4 text-accent" />
            </div>
            <div className="mt-5 space-y-3">
              {[
                { label: "GLB / glTF binary geometry", value: "parsed + optimized" },
                { label: "VRM avatar rigs", value: "GLB container" },
                { label: "USDZ packages", value: "zip container check" },
                { label: "Max file size", value: "50 MB" },
                { label: "External texture references", value: "rejected — embed as data URIs" },
                { label: "Optimization", value: "resample · weld · dedup · prune · texture→webp 1024" },
              ].map((spec) => (
                <div key={spec.label} className="flex items-center justify-between gap-4 rounded-lg border border-line bg-obsidian/40 px-4 py-2.5">
                  <span className="flex items-center gap-2.5 text-[13px] text-ink">
                    <Check className="size-3.5 shrink-0 text-accent" />
                    {spec.label}
                  </span>
                  <span className="font-mono text-[10px] text-faint">{spec.value}</span>
                </div>
              ))}
            </div>
            <p className="mt-5 border-t border-line pt-4 text-[11px] leading-relaxed text-faint">
              Equipment minted through the Asset Contract is ERC-1155: editions are shared, but slot binding is
              per-agent and fully revocable from this workshop.
            </p>
          </Panel>
        </div>
      </div>

      {/* slot library drawer */}
      <Modal
        open={openSlot !== null}
        onClose={() => setOpenSlot(null)}
        eyebrow={openSlot ? `${openSlot} slot · erc-1155` : undefined}
        title={openSlot ? `Equip ${SLOTS.find((s) => s.id === openSlot)?.label}` : undefined}
        wide
      >
        {openSlot && (
          <div className="space-y-2.5">
            {equipped[openSlot] && (
              <button
                type="button"
                onClick={async () => {
                  const slotToClear = openSlot;
                  try {
                    const res = await fetch("/api/equipment", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "unequip", agentId: agent.id, slot: slotToClear }),
                    });
                    if (!res.ok) {
                      const j = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
                      throw new Error(j.detail ?? j.title ?? `Request failed (${res.status})`);
                    }
                    const next = { ...equipped };
                    delete next[slotToClear];
                    setEquipped(next);
                    setOpenSlot(null);
                    toast({ kind: "info", title: "Slot cleared", body: `${SLOTS.find((s) => s.id === slotToClear)?.label} slot is now empty.` });
                  } catch (e) {
                    toast({ kind: "error", title: "Unequip failed", body: e instanceof Error ? e.message : "The server rejected the request" });
                  }
                }}
                className="flex w-full items-center gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-left transition-colors hover:border-danger/40"
              >
                <X className="size-4 text-faint" />
                <span className="text-[13px] text-muted">Unequip current item</span>
              </button>
            )}
            {library
              .filter((i) => i.slot === openSlot)
              .map((item) => {
                const compatible = isCompatible(item);
                const isEquipped = equipped[openSlot] === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!compatible || isEquipped}
                    onClick={() => {
                      equip(item);
                      setOpenSlot(null);
                    }}
                    className={cn(
                      "flex w-full items-center gap-4 rounded-xl border px-4 py-3.5 text-left transition-all",
                      isEquipped
                        ? "border-accent/50 bg-accent/[0.07]"
                        : compatible
                          ? "border-line bg-obsidian/40 hover:border-accent/40 hover:bg-raised/40"
                          : "cursor-not-allowed border-line bg-obsidian/30 opacity-50"
                    )}
                  >
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-lg border"
                      style={{ borderColor: `${item.color}55`, background: `${item.color}14`, color: item.color }}
                    >
                      {(() => {
                        const SlotIcon = SLOTS.find((s) => s.id === item.slot)?.icon ?? Boxes;
                        return <SlotIcon className="size-4.5" />;
                      })()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-ink">{item.name}</span>
                        <Badge tone="outline">ed. {item.supply}</Badge>
                        {isEquipped && <Badge tone="accent">equipped</Badge>}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-faint">
                        {item.note}
                        {!compatible && ` — requires ${item.compatible === "all" ? "any form" : item.compatible.join(" / ")} form`}
                      </p>
                    </div>
                    {isEquipped ? <Check className="size-4 text-accent" /> : <span className="micro !text-[8px] text-accent">equip →</span>}
                  </button>
                );
              })}
          </div>
        )}
      </Modal>
    </>
  );
}
