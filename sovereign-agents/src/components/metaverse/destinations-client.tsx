"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Plug, Settings2, Star } from "lucide-react";
import type { Platform } from "@/lib/types";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChainBadge } from "@/components/ui/chain";
import { Chip } from "@/components/ui/input";
import { DataTable } from "@/components/ui/table";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { usePrefs } from "@/stores/prefs";
import { PlatformIcon, adapterLabel } from "./platform-icon";
import { cn } from "@/lib/utils";

/* ── full destination catalog with adapter controls ── */

type LiveStatus = { authenticated: boolean; detail: string | null; latencyMs: number; checkedAt: string };

export function DestinationsClient({ platforms }: { platforms: Platform[] }) {
  const { toast } = useToast();
  const favorites = usePrefs((s) => s.destinationFavorites);
  const toggleDestination = usePrefs((s) => s.toggleDestination);
  const [favesOnly, setFavesOnly] = useState(false);
  const [live, setLive] = useState<Record<string, LiveStatus>>(() => {
    const initial: Record<string, LiveStatus> = {};
    for (const p of platforms) if (p.live) initial[p.id] = p.live;
    return initial;
  });
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [configId, setConfigId] = useState<string | null>(null);

  /* A destination is "connected" only when the live adapter probe succeeded
     (or when the platform catalog marks it connected). */
  const statusOf = (p: Platform) => {
    const st = live[p.id];
    if (st) return st.authenticated ? "connected" : "available";
    return p.status;
  };
  const configPlatform = platforms.find((p) => p.id === configId);

  /* favorites float to the top once any exist — stable sort keeps catalog order otherwise */
  const ordered = useMemo(() => {
    if (favorites.length === 0) return platforms;
    return [...platforms].sort(
      (a, b) => Number(favorites.includes(b.id)) - Number(favorites.includes(a.id))
    );
  }, [platforms, favorites]);

  const visible = favesOnly ? ordered.filter((p) => favorites.includes(p.id)) : ordered;

  const connect = async (p: Platform) => {
    if (connectingId) return;
    setConnectingId(p.id);
    try {
      // Real reachability probe against the platform API (HTTP).
      const res = await fetch(`/api/metaverse/adapters?platformId=${encodeURIComponent(p.id)}&force=1`, { cache: "no-store" });
      const j = (await res.json()) as { authenticated?: boolean; detail?: string | null; latencyMs?: number; checkedAt?: string };
      const st: LiveStatus = {
        authenticated: !!j.authenticated,
        detail: j.detail ?? null,
        latencyMs: j.latencyMs ?? 0,
        checkedAt: j.checkedAt ?? new Date().toISOString(),
      };
      setLive((prev) => ({ ...prev, [p.id]: st }));
      if (j.authenticated) {
        toast({
          kind: "success",
          title: "Adapter reachable",
          body: `${p.name} adapter responded in ${j.latencyMs} ms${j.detail ? ` · ${j.detail}` : ""}`,
        });
      } else {
        toast({
          kind: "error",
          title: "Adapter not reachable",
          body: j.detail ?? `${p.name} API did not respond`,
        });
      }
    } catch (e) {
      toast({ kind: "error", title: "Adapter check failed", body: e instanceof Error ? e.message : "Network error" });
    } finally {
      setConnectingId(null);
    }
  };

  return (
    <>
      <div className="mt-10 flex flex-wrap items-center gap-2" role="group" aria-label="Filter destinations">
        <Chip active={!favesOnly} onClick={() => setFavesOnly(false)}>
          All destinations
          <span className="ml-1.5 font-mono text-[10px] text-faint">{platforms.length}</span>
        </Chip>
        <Chip active={favesOnly} onClick={() => setFavesOnly(true)}>
          <Star className="mr-1 inline size-3" aria-hidden="true" />
          Favorites
          <span className="ml-1.5 font-mono text-[10px] text-faint">{favorites.length}</span>
        </Chip>
      </div>

      {favesOnly && visible.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-obsidian/40 px-6 py-16 text-center">
          <Star className="mb-4 size-6 text-faint" />
          <p className="font-display text-base font-semibold text-ink">No favorite destinations yet</p>
          <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted">
            Star a destination card to pin it here — favorites persist on this device and always surface first in the catalog.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((p, i) => {
          const status = statusOf(p);
          const st = live[p.id];
          const connecting = connectingId === p.id;
          const faved = favorites.includes(p.id);
          const measuredLatency = st ? st.latencyMs : p.latencyMs;
          return (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(i * 0.05, 0.3) }}
              className="panel card-scan flex flex-col p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <PlatformIcon platform={p} />
                <div className="flex items-center gap-2">
                  <StatusPill status={status} />
                  <button
                    type="button"
                    onClick={() => toggleDestination(p.id)}
                    aria-pressed={faved}
                    aria-label={faved ? `Remove ${p.name} from favorites` : `Add ${p.name} to favorites`}
                    title={faved ? "Remove from favorites" : "Add to favorites"}
                    className={cn(
                      "touch-target flex items-center justify-center rounded-lg border p-1.5 transition-colors",
                      faved
                        ? "border-gold/50 bg-gold/10 text-gold"
                        : "border-line bg-raised/40 text-faint hover:border-gold/40 hover:text-gold"
                    )}
                  >
                    <Star className="size-4" fill={faved ? "currentColor" : "none"} />
                  </button>
                </div>
              </div>

              <div className="mt-5 flex items-baseline justify-between gap-3">
                <h3 className="font-display text-lg font-semibold tracking-tight text-ink">{p.name}</h3>
                <span className="font-mono text-[10px] text-faint">adapter {adapterLabel(p.id)}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted">{p.description}</p>

              <div className="mt-5">
                <MicroLabel>Formats</MicroLabel>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {p.formats.map((f) => (
                    <Badge key={f} tone="outline">{f}</Badge>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <MicroLabel>Chains</MicroLabel>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {p.chains.map((c) => (
                    <ChainBadge key={c} chainId={c} />
                  ))}
                </div>
              </div>

              <div className="mt-5 space-y-2.5 border-t border-line pt-4">
                <div>
                  <div className="flex items-center justify-between font-mono text-[10px] text-faint">
                    <span>adapter latency (live probe)</span>
                    <span className={measuredLatency > 0 ? "text-muted" : ""}>
                      {measuredLatency > 0 ? `${measuredLatency}ms` : "not measured"}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-raised">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all duration-500",
                        measuredLatency === 0 ? "bg-line" : measuredLatency <= 180 ? "bg-accent" : "bg-gold"
                      )}
                      style={{ width: measuredLatency === 0 ? "100%" : `${Math.min(100, (measuredLatency / 300) * 100)}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between font-mono text-[10px] text-faint">
                  <span>recorded deployments</span>
                  <span className="text-muted">{p.deployments}</span>
                </div>
                <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-faint">
                  <span>publish support</span>
                  <span className={p.deploySupported ? "text-accent" : "text-gold"}>
                    {p.deploySupported ? (p.configured ? "ready" : "needs " + (p.configEnv ?? "API URL")) : "read-only"}
                  </span>
                </div>
                {st && (
                  <div
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 font-mono text-[10px] leading-relaxed",
                      st.authenticated ? "border-accent/30 bg-accent/5 text-accent" : "border-danger/40 bg-danger/10 text-danger"
                    )}
                    role="status"
                  >
                    {st.authenticated ? "LIVE" : "UNREACHABLE"} · {st.latencyMs}ms · {st.detail ?? "no detail"}
                  </div>
                )}
              </div>

              <div className="mt-5 border-t border-line pt-4">
                {status === "connected" ? (
                  <Button variant="outline" full size="sm" icon={<Settings2 className="size-3.5" />} onClick={() => setConfigId(p.id)}>
                    Configure adapter
                  </Button>
                ) : status === "available" ? (
                  <div>
                    <Button
                      variant="primary"
                      full
                      size="sm"
                      disabled={connecting}
                      icon={<Plug className="size-3.5" />}
                      onClick={() => connect(p)}
                    >
                      {connecting ? "Establishing handshake…" : "Connect adapter"}
                    </Button>
                    {connecting && (
                      <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-raised">
                        <motion.div
                          className="h-full rounded-full bg-spectrum"
                          initial={{ width: "5%" }}
                          animate={{ width: "100%" }}
                          transition={{ duration: 1.9, ease: "easeInOut" }}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <Button variant="secondary" full size="sm" disabled>
                    Certification in progress
                  </Button>
                )}
              </div>
            </motion.div>
          );
        })}
        </div>
      )}

      {/* comparison table */}
      <div className="mt-16">
        <div className="micro mb-3 text-accent">Adapter comparison</div>
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
          Destinations at a glance
        </h2>
        <div className="mt-6">
          <DataTable
            empty="No destinations in catalog"
            columns={[
              {
                key: "platform",
                label: "Platform",
                render: (r: Platform) => (
                  <span className="flex items-center gap-3">
                    <PlatformIcon platform={r} size={30} />
                    <span className="text-sm font-medium text-ink">{r.name}</span>
                  </span>
                ),
              },
              {
                key: "status",
                label: "Status",
                render: (r: Platform) => <StatusPill status={statusOf(r)} />,
              },
              {
                key: "formats",
                label: "Formats",
                render: (r: Platform) => (
                  <span className="font-mono text-xs text-muted">{r.formats.join(" · ")}</span>
                ),
              },
              {
                key: "chains",
                label: "Chains",
                render: (r: Platform) => (
                  <span className="flex flex-wrap gap-1.5">
                    {r.chains.map((c) => (
                      <ChainBadge key={c} chainId={c} />
                    ))}
                  </span>
                ),
              },
              {
                key: "latency",
                label: "Latency",
                render: (r: Platform) => {
                  const lat = live[r.id]?.latencyMs ?? r.latencyMs;
                  return (
                    <span className={cn("font-mono text-xs", lat === 0 ? "text-faint" : lat <= 180 ? "text-accent" : "text-gold")}>
                      {lat > 0 ? `${lat}ms` : "not measured"}
                    </span>
                  );
                },
              },
              {
                key: "deployments",
                label: "Deployments",
                render: (r: Platform) => (
                  <span className="font-mono text-xs text-muted">{r.deployments}</span>
                ),
              },
            ]}
            rows={platforms}
          />
        </div>
      </div>

      {/* configure modal */}
      <Modal
        open={!!configPlatform}
        onClose={() => setConfigId(null)}
        eyebrow="Adapter configuration"
        title={configPlatform ? `${configPlatform.name} adapter` : ""}
      >
        {configPlatform && (
          <div className="space-y-5">
            <div className="flex items-center justify-between rounded-xl border border-line bg-obsidian/50 px-4 py-3">
              <span className="micro">Adapter implementation</span>
              <span className="font-mono text-xs text-accent">{adapterLabel(configPlatform.id)}</span>
            </div>
            <div className="divide-y divide-line/60 rounded-xl border border-line bg-obsidian/40">
              <ConfigRow label="Upstream API" value={configPlatform.endpoint ?? "not configured"} />
              <ConfigRow label="Configured by" value={configPlatform.configEnv ?? "—"} />
              <ConfigRow label="API configured" value={configPlatform.configured ? "yes" : "no"} />
              <ConfigRow
                label="Publish support"
                value={configPlatform.deploySupported ? (configPlatform.configured ? "ready" : `requires ${configPlatform.configEnv ?? "API URL"}`) : "not available"}
              />
              <ConfigRow label="Recorded deployments" value={String(configPlatform.deployments)} />
              <ConfigRow label="Asset pipeline" value={configPlatform.formats.join(" → ") + " conversion on deploy"} />
              {live[configPlatform.id] && (
                <ConfigRow
                  label="Last live probe"
                  value={`${live[configPlatform.id].authenticated ? "reachable" : "unreachable"} · ${live[configPlatform.id].latencyMs}ms`}
                />
              )}
            </div>
            {configPlatform.adapterNote && (
              <p className="rounded-xl border border-line bg-obsidian/40 p-3.5 text-[12px] leading-relaxed text-muted">
                {configPlatform.adapterNote}
              </p>
            )}
            {live[configPlatform.id]?.detail && (
              <p className="font-mono text-[10px] leading-relaxed text-faint">
                {live[configPlatform.id].detail}
              </p>
            )}
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                variant="primary"
                full
                icon={<Plug className="size-3.5" />}
                disabled={connectingId === configPlatform.id}
                onClick={() => void connect(configPlatform)}
              >
                {connectingId === configPlatform.id ? "Probing…" : "Probe adapter now"}
              </Button>
              <Button variant="secondary" full onClick={() => setConfigId(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function ConfigRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <span className="micro">{label}</span>
      <span className="break-all font-mono text-[11px] text-muted">{value}</span>
    </div>
  );
}
