"use client";

import { useState } from "react";
import { Loader2, Send, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { Skeleton } from "@/components/ui/skeleton";
import { CopyButton } from "@/components/ui/copy-share";
import { cn } from "@/lib/utils";

/* ── interactive API console — real GET requests against the live API ── */

const ENDPOINTS: { path: string; method: "GET"; desc: string }[] = [
  { path: "/api/health", method: "GET", desc: "Liveness probe — uptime, memory, entity counts." },
  { path: "/api/metrics", method: "GET", desc: "Platform metrics bundle — exchange, network, community, ops." },
  { path: "/api/agents", method: "GET", desc: "Agent registry with provenance and runtime bindings." },
  { path: "/api/search?q=atlas", method: "GET", desc: "Federated fuzzy search across agents, creators, listings." },
  { path: "/api/marketplace/listings", method: "GET", desc: "Active exchange listings with offers." },
  { path: "/api/activity", method: "GET", desc: "Event-sourced network feed — mints, sales, deploys." },
  { path: "/api/feature-flags", method: "GET", desc: "Feature flag registry with rollout percentages." },
  { path: "/api/openapi", method: "GET", desc: "Machine-readable OpenAPI 3.1 description of the API." },
];

const MAX_DISPLAY_CHARS = 6000;

interface ConsoleResult {
  status: number;
  ms: number;
  body: string;
}

export function ApiConsole() {
  const [endpoint, setEndpoint] = useState(ENDPOINTS[0].path);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ConsoleResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selected = ENDPOINTS.find((e) => e.path === endpoint) ?? ENDPOINTS[0];

  const send = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await fetch(endpoint, { headers: { Accept: "application/json" } });
      const ms = Math.max(1, Math.round(performance.now() - t0));
      const json = await res.json().catch(() => ({ note: "non-JSON response" }));
      setResult({ status: res.status, ms, body: JSON.stringify(json, null, 2) });
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setPending(false);
    }
  };

  const truncated = result ? result.body.length > MAX_DISPLAY_CHARS : false;
  const display = result ? (truncated ? result.body.slice(0, MAX_DISPLAY_CHARS) + "\n… truncated for display — copy for the full payload" : result.body) : "";
  const statusTone = result ? (result.status < 400 ? "accent" : result.status < 500 ? "gold" : "danger") : "neutral";

  return (
    <Panel className="overflow-hidden p-5" aria-label="Interactive API console">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg border border-accent/30 bg-accent/10 text-accent">
            <Terminal className="size-4" />
          </span>
          <div>
            <div className="text-sm font-semibold text-ink">API console</div>
            <p className="font-mono text-[10px] text-faint">{selected.method} {selected.path} — {selected.desc}</p>
          </div>
        </div>
        <span className="micro !text-[9px]">read-only · same-origin</span>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Endpoint">
          <Select value={endpoint} onChange={(e) => setEndpoint(e.target.value)} aria-label="API endpoint">
            {ENDPOINTS.map((e) => (
              <option key={e.path} value={e.path}>
                {e.method} {e.path}
              </option>
            ))}
          </Select>
        </Field>
        <Button
          variant="primary"
          onClick={() => void send()}
          disabled={pending}
          icon={pending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          className="h-11"
          aria-label={`Send GET request to ${endpoint}`}
        >
          {pending ? "Sending…" : "Send"}
        </Button>
      </div>

      <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-[0.16em] text-faint">
        Requests are rate-limited per IP — the console sends one request per click. Prefer /api/health for uptime polling.
      </p>

      <div className="mt-5" aria-live="polite" aria-busy={pending}>
        {pending ? (
          <div className="space-y-2" aria-label="Response loading">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-28 w-full" />
          </div>
        ) : error ? (
          <div className="rounded-xl border border-danger/30 bg-danger/5 p-4" role="alert">
            <span className="font-mono text-xs text-danger">request failed — {error}</span>
          </div>
        ) : result ? (
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone={statusTone} dot>
                {result.status} {result.status < 400 ? "ok" : result.status < 500 ? "client error" : "server error"}
              </Badge>
              <span className="font-mono text-[10px] text-faint">latency {result.ms} ms</span>
              <span className="font-mono text-[10px] text-faint">
                {result.body.length.toLocaleString()} chars{truncated ? " (truncated)" : ""}
              </span>
              <span className="ml-auto">
                <CopyButton value={result.body} label="Copy response" />
              </span>
            </div>
            <div className={cn("scroll-region mt-3 rounded-xl border border-line bg-void/70 p-4")}>
              <pre className="min-w-max font-mono text-xs leading-relaxed text-cyanx">{display}</pre>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-line bg-obsidian/40 p-6 text-center">
            <p className="font-mono text-[11px] text-faint">Pick an endpoint and press Send — the live response lands here.</p>
          </div>
        )}
      </div>
    </Panel>
  );
}
