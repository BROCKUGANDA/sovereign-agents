"use client";

import { useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, Loader2, PlugZap, RefreshCw } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel, SectionHeading, Skeleton } from "@/components/ui/panel";
import { DataTable } from "@/components/ui/table";
import { Badge, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import type { Platform } from "@/lib/types";

const LAST_SYNC: Record<string, string> = {
  "pf-hyperverse": "2m ago",
  "pf-decentraland": "14m ago",
  "pf-somnium": "—",
  "pf-voxels": "—",
  "pf-spatial": "—",
};

interface ApiKey {
  id: string;
  label: string;
  prefix: string;
  suffix: string;
  env: "live" | "test";
}

const INITIAL_KEYS: ApiKey[] = [
  { id: "k1", label: "Production key", prefix: "sk_live", suffix: "abc123", env: "live" },
  { id: "k2", label: "Integration test key", prefix: "sk_test", suffix: "9f2d1a", env: "test" },
];

function randomSuffix() {
  return Math.random().toString(36).slice(2, 8);
}

export function AdminIntegrations() {
  const { toast } = useToast();
  const platforms = useApi<{ platforms: Platform[] }>("/api/platforms");

  const [connected, setConnected] = useState<Record<string, boolean>>({});
  const [testing, setTesting] = useState<string | null>(null);
  const [keys, setKeys] = useState(INITIAL_KEYS);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const isConnected = (p: Platform) => connected[p.id] ?? p.status === "connected";

  const testWebhook = (p: Platform) => {
    setTesting(p.id);
    setTimeout(() => {
      setTesting(null);
      toast({
        kind: "success",
        title: `Webhook test — ${p.name}`,
        body: `Delivery succeeded in ${(p.latencyMs || 120) + 38}ms with a 200 response. Signature verified.`,
      });
    }, 1500);
  };

  const toggleConnection = (p: Platform) => {
    const next = !isConnected(p);
    setConnected((c) => ({ ...c, [p.id]: next }));
    toast({
      kind: next ? "success" : "info",
      title: next ? `${p.name} connected` : `${p.name} disconnected`,
      body: next
        ? `Adapter handshake complete — formats ${p.formats.join(", ")} available for deployment.`
        : `Adapter detached. Existing deployments are paused until reconnection.`,
    });
  };

  const copyKey = (k: ApiKey) => {
    navigator.clipboard?.writeText(`${k.prefix}_${"•".repeat(24)}${k.suffix}`).catch(() => {});
    setCopiedKey(k.id);
    setTimeout(() => setCopiedKey(null), 1400);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Metaverse adapters"
        title="Integrations"
        description="Platform adapters, webhook health and API credentials for the deployment network."
        actions={
          <div className="flex items-center gap-2">
            <StatusPill status="active" />
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">2 connected</span>
          </div>
        }
      />

      <section className="space-y-4">
        <SectionHeading eyebrow="Adapters" title="Platforms" className="max-w-lg" />
        {platforms.loading && !platforms.data ? (
          <Skeleton className="h-72" />
        ) : (
          <DataTable
            empty="No platforms registered"
            rows={platforms.data?.platforms ?? []}
            columns={[
              {
                key: "platform",
                label: "Platform",
                render: (p: Platform) => (
                  <div className="flex items-center gap-3">
                    <span
                      className="flex size-8 items-center justify-center rounded-lg border border-line"
                      style={{ background: `hsl(${p.hue} 70% 60% / 0.12)`, color: `hsl(${p.hue} 80% 70%)` }}
                    >
                      <PlugZap className="size-4" />
                    </span>
                    <div>
                      <div className="text-sm font-medium text-ink">{p.name}</div>
                      <div className="font-mono text-[10px] text-faint">{formatNumber(p.deployments)} deployments</div>
                    </div>
                  </div>
                ),
              },
              {
                key: "status",
                label: "Adapter",
                render: (p: Platform) => <StatusPill status={isConnected(p) ? "connected" : p.status} />,
              },
              {
                key: "formats",
                label: "Formats",
                render: (p: Platform) => (
                  <div className="flex gap-1.5">
                    {p.formats.map((f) => (
                      <Badge key={f} tone="outline">{f}</Badge>
                    ))}
                  </div>
                ),
              },
              {
                key: "latency",
                label: "Latency",
                render: (p: Platform) => (
                  <span className="font-mono text-xs text-muted">{p.latencyMs ? `${p.latencyMs}ms` : "—"}</span>
                ),
              },
              { key: "sync", label: "Last sync", render: (p: Platform) => <span className="font-mono text-xs text-muted">{LAST_SYNC[p.id] ?? "—"}</span> },
              {
                key: "actions",
                label: "Actions",
                className: "text-right",
                render: (p: Platform) => (
                  <div className="flex justify-end gap-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={testing === p.id || !isConnected(p)}
                      onClick={() => testWebhook(p)}
                    >
                      {testing === p.id ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" />
                          Testing
                        </>
                      ) : (
                        "Test webhook"
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant={isConnected(p) ? "danger" : "outline"}
                      disabled={p.status === "coming"}
                      onClick={() => toggleConnection(p)}
                    >
                      {isConnected(p) ? "Disconnect" : "Connect"}
                    </Button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </section>

      <section className="space-y-4">
        <SectionHeading
          eyebrow="Credentials"
          title="API keys"
          description="Server-to-server access to the Sovereign API. Keys are scoped per environment and rotate without downtime."
          className="max-w-lg"
        />
        <Panel className="divide-y divide-line/60">
          {keys.map((k) => {
            const shown = revealed[k.id];
            return (
              <div key={k.id} className="flex flex-wrap items-center gap-4 p-5">
                <KeyRound className={k.env === "live" ? "size-5 shrink-0 text-gold" : "size-5 shrink-0 text-cyanx"} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-ink">{k.label}</span>
                    <Badge tone={k.env === "live" ? "gold" : "cyan"}>{k.env}</Badge>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <code className="rounded-md border border-line bg-void/60 px-2.5 py-1 font-mono text-[11px] text-cyanx">
                      {shown ? `${k.prefix}_${"•".repeat(24)}${k.suffix}` : `${k.prefix}_••••••••••••${k.suffix.slice(0, 2)}••••`}
                    </code>
                    <button
                      type="button"
                      onClick={() => setRevealed((r) => ({ ...r, [k.id]: !r[k.id] }))}
                      className="rounded-lg border border-line bg-raised/40 p-1.5 text-faint transition-colors hover:border-accent/40 hover:text-ink"
                      aria-label={shown ? "Hide key" : "Show key"}
                    >
                      {shown ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyKey(k)}
                      className="rounded-lg border border-line bg-raised/40 p-1.5 text-faint transition-colors hover:border-accent/40 hover:text-ink"
                      aria-label="Copy key"
                    >
                      {copiedKey === k.id ? <Check className="size-3.5 text-accent" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>
                  <p className="mt-1.5 font-mono text-[10px] text-faint">created 2025 · last used 2h ago · full access</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw className="size-3.5" />}
                  onClick={() => {
                    const suffix = randomSuffix();
                    setKeys((prev) => prev.map((x) => (x.id === k.id ? { ...x, suffix } : x)));
                    toast({
                      kind: "chain",
                      title: "Key rotated",
                      body: `${k.label} rotated to ${k.prefix}_…${suffix}. The previous key stays valid for 24 hours.`,
                    });
                  }}
                >
                  Rotate
                </Button>
              </div>
            );
          })}
        </Panel>
      </section>
    </div>
  );
}
