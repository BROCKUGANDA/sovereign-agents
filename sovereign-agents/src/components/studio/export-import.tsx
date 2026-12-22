"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Download, FileJson, Loader2, Upload } from "lucide-react";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { capById } from "@/lib/catalog";
import type { Agent, AgentForm } from "@/lib/types";

/* ── export / import agent configuration ──────────────────
   Export serializes the agent to a JSON blob download; import
   validates a config file (name + capabilities required) and
   creates a new draft through POST /api/agents. */

interface ImportPreview {
  name: string;
  tagline: string;
  category?: string;
  capabilities: string[];
  rarity?: string;
  payload: Record<string, unknown>;
}

const asString = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const asStringArray = (v: unknown): string[] | undefined =>
  Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]) : undefined;
const asNumber = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const asForm = (v: unknown): AgentForm | undefined =>
  v && typeof v === "object" && typeof (v as AgentForm).type === "string" && typeof (v as AgentForm).primary === "string"
    ? (v as AgentForm)
    : undefined;

export function ExportImport({ agent }: { agent: Agent }) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState<{ id: string; name: string } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  /* ── export ── */
  const downloadConfig = () => {
    const config = {
      name: agent.name,
      tagline: agent.tagline,
      description: agent.description,
      category: agent.category,
      capabilities: agent.capabilities,
      traits: agent.traits,
      stats: agent.stats,
      languages: agent.languages,
      availability: agent.availability,
      runtime: agent.runtime,
      royaltyBps: agent.royaltyBps,
      licenseTerms: agent.licenseTerms,
      form: agent.form,
      rarity: agent.rarity,
      version: agent.version,
    };
    try {
      const blob = new Blob([JSON.stringify(config, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${agent.id}-config.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({
        kind: "success",
        title: "Config downloaded",
        body: `${agent.name}’s configuration was serialized to ${agent.id}-config.json.`,
      });
    } catch {
      toast({ kind: "error", title: "Download failed", body: "The browser blocked the file export. Try again." });
    }
  };

  /* ── import: read + validate ── */
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not-an-object");
      const raw = parsed as Record<string, unknown>;
      const name = asString(raw.name).trim();
      const capabilities = asStringArray(raw.capabilities) ?? [];
      if (!name || capabilities.length === 0) {
        toast({
          kind: "error",
          title: "Invalid config",
          body: "An agent config needs at least a name and a capabilities array.",
        });
        return;
      }
      setImported(null);
      setPreview({
        name,
        tagline: asString(raw.tagline),
        category: asString(raw.category) || undefined,
        capabilities,
        rarity: asString(raw.rarity) || undefined,
        payload: raw,
      });
    } catch {
      toast({ kind: "error", title: "Could not read config", body: "The file is not valid JSON — export it again from the Studio." });
    } finally {
      /* allow re-selecting the same file */
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  /* ── import: create the draft ── */
  const createDraft = async () => {
    if (!preview || importing) return;
    setImporting(true);
    setImportError(null);
    const p = preview.payload;
    const looksLikeRuntime =
      p.runtime &&
      typeof p.runtime === "object" &&
      !Array.isArray(p.runtime) &&
      typeof (p.runtime as { provider?: unknown }).provider === "string" &&
      typeof (p.runtime as { model?: unknown }).model === "string";
    const lt = p.licenseTerms;
    const looksLikeLicenseTerms =
      lt && typeof lt === "object" && !Array.isArray(lt)
        ? ["personal", "commercial", "derivative", "exclusive"].every((k) => typeof (lt as Record<string, unknown>)[k] === "boolean")
        : false;
    const body = {
      name: preview.name,
      creatorId: agent.creatorId,
      tagline: asString(p.tagline),
      description: asString(p.description),
      category: asString(p.category, agent.category),
      capabilities: preview.capabilities,
      languages: asStringArray(p.languages) ?? agent.languages,
      availability: asString(p.availability, agent.availability),
      traits: Array.isArray(p.traits) ? p.traits : [],
      stats: p.stats && typeof p.stats === "object" && !Array.isArray(p.stats) ? p.stats : undefined,
      runtime: looksLikeRuntime ? p.runtime : undefined,
      form: asForm(p.form),
      royaltyBps: asNumber(p.royaltyBps) ?? agent.royaltyBps,
      licenseTerms: looksLikeLicenseTerms ? lt : undefined,
      rarity: asString(p.rarity, "standard"),
    };
    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as { title?: string; detail?: string };
        throw new Error(problem.detail ?? problem.title ?? "The registry refused the config.");
      }
      const { agent: draft } = (await res.json()) as { agent: Agent };
      setImported({ id: draft.id, name: draft.name });
      toast({
        kind: "success",
        title: "Draft created",
        body: `${draft.name} was imported as a draft — continue in the Identity Forge.`,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Import failed. Try again.";
      setImportError(msg);
      toast({ kind: "error", title: "Import failed", body: msg });
    } finally {
      setImporting(false);
    }
  };

  const closePreview = () => {
    setPreview(null);
    setImported(null);
    setImportError(null);
  };

  return (
    <Panel className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <MicroLabel className="text-accent">configuration portability</MicroLabel>
        <span className="font-mono text-xs text-faint">v{agent.version}</span>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        Move {agent.name}’s configuration between devices or share a blueprint. Exports carry identity, vessel,
        capabilities, runtime binding and license terms — never private memory or keys.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {/* export */}
        <div className="flex flex-col rounded-xl border border-line bg-obsidian/50 p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg border border-accent/40 bg-accent/10 text-accent" aria-hidden="true">
              <Download className="size-4" />
            </span>
            <div>
              <h4 className="text-[13px] font-semibold text-ink">Download config</h4>
              <p className="text-[11px] text-faint">JSON snapshot of the live configuration</p>
            </div>
          </div>
          <p className="mt-3 flex-1 font-mono text-[10px] leading-relaxed text-faint">
            {agent.id}-config.json · form {agent.form.type} · {agent.capabilities.length} capabilities
          </p>
          <Button variant="secondary" className="mt-4" icon={<Download className="size-4" />} onClick={downloadConfig}>
            Download config
          </Button>
        </div>

        {/* import */}
        <div className="flex flex-col rounded-xl border border-line bg-obsidian/50 p-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg border border-violet/40 bg-violet/10 text-violet" aria-hidden="true">
              <Upload className="size-4" />
            </span>
            <div>
              <h4 className="text-[13px] font-semibold text-ink">Import config</h4>
              <p className="text-[11px] text-faint">.json file · creates a new draft</p>
            </div>
          </div>
          <p className="mt-3 flex-1 font-mono text-[10px] leading-relaxed text-faint">
            requires name + capabilities · previewed before anything is written
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void onFile(e.target.files?.[0])}
            className="hidden"
            aria-hidden="true"
            tabIndex={-1}
          />
          <Button variant="outline" className="mt-4" icon={<FileJson className="size-4" />} onClick={() => fileRef.current?.click()}>
            Choose file…
          </Button>
        </div>
      </div>

      {/* preview / result modal */}
      <Modal
        open={!!preview}
        onClose={closePreview}
        eyebrow={imported ? "Import complete" : "Import preview"}
        title={imported ? "Draft created" : preview ? `Import ${preview.name}?` : ""}
      >
        {imported ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3 rounded-xl border border-accent/30 bg-accent/[0.06] p-4">
              <CheckCircle2 className="size-5 shrink-0 text-accent" />
              <p className="text-sm leading-relaxed text-muted">
                <span className="font-medium text-ink">{imported.name}</span> was registered as a draft in the forge —
                nothing is on-chain until you mint.
              </p>
            </div>
            <div className="flex gap-3">
              <Button variant="ghost" full onClick={closePreview}>
                Done
              </Button>
              <Button variant="primary" full href="/create/identity">
                Open Identity Forge
              </Button>
            </div>
          </div>
        ) : (
          preview && (
            <div className="space-y-5">
              <dl className="space-y-2.5 rounded-xl border border-line bg-obsidian/50 p-4 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-faint">Name</dt>
                  <dd className="font-medium text-ink">{preview.name}</dd>
                </div>
                {preview.tagline && (
                  <div className="flex justify-between gap-4">
                    <dt className="shrink-0 text-faint">Tagline</dt>
                    <dd className="truncate text-muted">{preview.tagline}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-faint">Category</dt>
                  <dd className="font-mono text-xs text-muted">{preview.category ?? "—"}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-faint">Rarity</dt>
                  <dd className="font-mono text-xs text-muted">{preview.rarity ?? "standard"}</dd>
                </div>
                <div>
                  <dt className="text-faint">Capabilities ({preview.capabilities.length})</dt>
                  <dd className="mt-2 flex flex-wrap gap-1.5">
                    {preview.capabilities.slice(0, 8).map((c) => (
                      <Badge key={c} tone="outline">
                        {capById(c)?.short ?? c}
                      </Badge>
                    ))}
                  </dd>
                </div>
              </dl>
              <p className="text-xs leading-relaxed text-faint">
                Importing registers a fresh draft owned by you — it does not touch {agent.name} or anything on-chain.
              </p>
              {importError && (
                <p role="alert" className="text-xs text-danger">
                  {importError}
                </p>
              )}
              <div className="flex gap-3">
                <Button variant="ghost" full onClick={closePreview} disabled={importing}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  full
                  onClick={() => void createDraft()}
                  disabled={importing}
                  icon={importing ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                >
                  {importing ? "Creating draft…" : "Create draft"}
                </Button>
              </div>
            </div>
          )
        )}
      </Modal>
    </Panel>
  );
}
