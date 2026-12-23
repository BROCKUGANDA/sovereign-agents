"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Dna, RefreshCw } from "lucide-react";
import { PageHeader, Panel, Skeleton, Stat } from "@/components/ui/panel";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import type { GenesisCollection, GenesisEvent, GenesisRecord, GenesisTemplate, MintLifecycle } from "@/lib/types";

interface Overview {
  agents: { id: string; name: string; status: string; genesisTier: string; genesisOriginLabel: string; genesisLegacy: boolean }[];
  distribution: { id: string; name: string; count: number; maxSupply: number }[];
  collections: GenesisCollection[];
  templates: GenesisTemplate[];
  records: GenesisRecord[];
  lifecycles: MintLifecycle[];
  events: GenesisEvent[];
}

/** Admin Genesis Control Center: collections, templates, mint monitors and recovery. */
export function AdminGenesis() {
  const { toast } = useToast();
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [colName, setColName] = useState("");
  const [colDesc, setColDesc] = useState("");
  const [colCap, setColCap] = useState("100");
  const [colStatus, setColStatus] = useState<"draft" | "published">("draft");
  const [tplName, setTplName] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [tplCaps, setTplCaps] = useState("coding");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/genesis", { cache: "no-store" });
      const json = (await res.json()) as Overview;
      setData(json);
    } catch {
      toast({ kind: "error", title: "Could not load genesis state" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    // Deferred so the initial state update happens after the effect's synchronous phase.
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const call = async (url: string, method: string, body: unknown, success: string) => {
    setBusy(url + method);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
      if (!res.ok) throw new Error(json.detail ?? json.title ?? `Request failed (${res.status})`);
      toast({ kind: "success", title: success });
      await load();
    } catch (e) {
      toast({ kind: "error", title: "Action failed", body: e instanceof Error ? e.message : "Try again" });
    } finally {
      setBusy(null);
    }
  };

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-6 pb-24 pt-10">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  const recovering = data.lifecycles.filter((l) => l.state === "RECOVERING");
  const records = data.records ?? [];
  const lifecycles = data.lifecycles ?? [];

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-10">
      <PageHeader
        eyebrow="Admin / Genesis"
        title="Genesis Control Center"
        description="Curated collections, blueprint templates, mint lifecycle monitoring and metadata recovery. Tier and supply are enforced by policy and on-chain vouchers."
        actions={
          <Button variant="secondary" size="sm" onClick={() => void load()} icon={<RefreshCw className="size-3.5" />}>
            Refresh
          </Button>
        }
      />

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Genesis collections" value={data.collections.length} sub={`${data.collections.filter((c) => c.status === "published").length} published`} />
        <Stat label="Templates" value={data.templates.length} sub={`${data.templates.filter((t) => t.active).length} active`} />
        <Stat label="Genesis records" value={records.length} sub={`${records.filter((r) => r.status === "verified").length} verified`} />
        <Stat label="Recovery queue" value={recovering.length} sub="confirmed mints awaiting metadata" />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Panel className="p-5">
          <div className="flex items-center gap-2"><Dna className="size-4 text-accent" aria-hidden="true" /><MicroLabel bright>Create official genesis collection</MicroLabel></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Name"><Input value={colName} onChange={(e) => setColName(e.target.value)} placeholder="Obsidian Lineage" /></Field>
            <Field label="Total supply cap" hint="0 = open (tier caps still apply)"><Input type="number" min={0} value={colCap} onChange={(e) => setColCap(e.target.value)} /></Field>
            <Field label="Description"><Input value={colDesc} onChange={(e) => setColDesc(e.target.value)} placeholder="Curated first season" /></Field>
            <Field label="Initial status">
              <Select value={colStatus} onChange={(e) => setColStatus(e.target.value as "draft" | "published")}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </Select>
            </Field>
          </div>
          <p className="mt-2 text-[11px] text-faint">Uses the five default tiers. TRANSCENDENT mints require an admin-signed prepare. Created collections start with platform-owned supply and a fixed tier policy.</p>
          <Button
            className="mt-4"
            variant="primary"
            size="sm"
            disabled={busy !== null || colName.trim().length < 2}
            onClick={() => void call("/api/genesis/collections", "POST", { name: colName, description: colDesc, supplyCap: Number(colCap) || 0, status: colStatus }, "Genesis collection created").then(() => { setColName(""); setColDesc(""); })}
          >
            Create collection
          </Button>
        </Panel>

        <Panel className="p-5">
          <div className="flex items-center gap-2"><Dna className="size-4 text-accent" aria-hidden="true" /><MicroLabel bright>Create genesis template</MicroLabel></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Field label="Name"><Input value={tplName} onChange={(e) => setTplName(e.target.value)} placeholder="Strategist Blueprint" /></Field>
            <Field label="Required capabilities" hint="comma separated catalog ids (e.g. coding, game)"><Input value={tplCaps} onChange={(e) => setTplCaps(e.target.value)} /></Field>
            <Field label="Description"><Input value={tplDesc} onChange={(e) => setTplDesc(e.target.value)} /></Field>
          </div>
          <Button
            className="mt-4"
            variant="primary"
            size="sm"
            disabled={busy !== null || tplName.trim().length < 2}
            onClick={() => void call("/api/genesis/templates", "POST", { name: tplName, description: tplDesc, capabilities: tplCaps.split(",").map((s) => s.trim()).filter(Boolean) }, "Genesis template created").then(() => { setTplName(""); setTplDesc(""); })}
          >
            Create template
          </Button>
        </Panel>
      </div>

      <Panel className="mt-6 p-5">
        <MicroLabel bright>Collections</MicroLabel>
        {data.collections.length === 0 ? (
          <p className="mt-3 text-sm text-faint">No official genesis collections yet.</p>
        ) : (
          <div className="mt-3 space-y-2">
            {data.collections.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-obsidian/50 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <div className="font-medium text-ink">{c.name} <span className="font-mono text-[10px] text-faint">{c.id}</span></div>
                  <div className="text-xs text-faint">supply cap {c.supplyCap || "open"} · {c.tiers.length} tiers</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={c.status === "published" ? "accent" : c.status === "paused" ? "gold" : "outline"}>{c.status}</Badge>
                  {c.status !== "published" && <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void call("/api/genesis/collections", "PATCH", { id: c.id, status: "published" }, "Collection published")}>Publish</Button>}
                  {c.status === "published" && <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void call("/api/genesis/collections", "PATCH", { id: c.id, status: "paused" }, "Collection paused")}>Pause</Button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel className="mt-6 p-5">
        <MicroLabel bright>Mint lifecycle monitor</MicroLabel>
        {lifecycles.length === 0 ? (
          <p className="mt-3 text-sm text-faint">No mint lifecycle has been prepared yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-faint">
                <tr><th className="py-2 pr-3">Agent</th><th className="py-2 pr-3">State</th><th className="py-2 pr-3">Tier / edition</th><th className="py-2 pr-3">Attempts</th><th className="py-2 pr-3">Tx</th><th className="py-2">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {lifecycles.slice(0, 30).map((l) => {
                  const agent = data.agents.find((a) => a.id === l.agentId);
                  return (
                    <tr key={l.id}>
                      <td className="py-2 pr-3"><Link href={`/agents/${l.agentId}/passport`} className="text-accent hover:underline">{agent?.name ?? l.agentId}</Link></td>
                      <td className="py-2 pr-3 font-mono">{l.state}</td>
                      <td className="py-2 pr-3">{l.tier.toUpperCase()} #{l.editionNumber}{l.supplyCap ? ` / ${l.supplyCap}` : ""}</td>
                      <td className="py-2 pr-3 font-mono">{l.attempt}</td>
                      <td className="py-2 pr-3 font-mono text-faint">{l.txHash ? `${l.txHash.slice(0, 10)}…` : "—"}</td>
                      <td className="py-2">
                        {l.state === "RECOVERING" ? (
                          <Button size="sm" variant="primary" disabled={busy !== null} onClick={() => void call(`/api/genesis/agents/${l.agentId}/presentation`, "POST", { action: "recover" }, "Metadata verified")}>Recover</Button>
                        ) : l.consumed ? (
                          <Badge tone="accent">consumed</Badge>
                        ) : (
                          <span className="text-faint">{l.state === "FAILED" ? "retry via prepare" : "awaiting wallet"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="mt-6 p-5">
        <MicroLabel bright>Recent genesis events</MicroLabel>
        <ol className="mt-3 space-y-2 text-xs">
          {(data.events ?? []).slice(0, 20).map((e) => (
            <li key={e.id} className="flex items-start justify-between gap-3 border-b border-line/60 pb-2 last:border-0">
              <span className="min-w-0 text-muted"><span className="font-mono text-accent">{e.type}</span> · {e.detail}</span>
              <span className="shrink-0 font-mono text-faint">{new Date(e.at).toLocaleString()}</span>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
