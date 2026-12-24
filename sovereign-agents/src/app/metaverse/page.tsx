import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, RefreshCw, Rocket, ShieldCheck, Workflow } from "lucide-react";
import { db, getAgent, getDeployments } from "@/lib/db";
import { getPlatformsWithStatus } from "@/lib/metaverse/status";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChainBadge } from "@/components/ui/chain";
import { PageHeader, Panel, Skeleton, Stat } from "@/components/ui/panel";
import { OrbitDecor } from "@/components/metaverse/orbit-decor";
import { PlatformIcon } from "@/components/metaverse/platform-icon";
import { timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Metaverse Deployment Network",
  description:
    "Deploy sovereign agent NFTs across interoperable open metaverse worlds — Hyperfy, Decentraland, Somnium Space, Voxels and more. Validate, convert, deploy and sync from one console.",
};

export default function MetaversePage() {
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <Suspense fallback={<HubFallback />}>
        <HubContent />
      </Suspense>
    </div>
  );
}

function HubFallback() {
  return (
    <div aria-busy="true" aria-label="Loading deployment network">
      <Skeleton className="h-3 w-48" />
      <Skeleton className="mt-5 h-14 w-full max-w-2xl" />
      <Skeleton className="mt-4 h-4 max-w-xl" />
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px]" />
        ))}
      </div>
      <Skeleton className="mt-12 h-40" />
      <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-72" />
        ))}
      </div>
    </div>
  );
}

const STEPS = [
  {
    icon: ShieldCheck,
    title: "Validate",
    blurb: "Asset integrity, ownership proof and capability manifest are verified against the identity contract.",
  },
  {
    icon: Workflow,
    title: "Convert",
    blurb: "The adapter pipeline transforms the agent form into each world's native format — GLB, VRM, USDZ or VOX.",
  },
  {
    icon: Rocket,
    title: "Deploy",
    blurb: "The agent is instantiated in the chosen region and land parcel with a signed deployment receipt.",
  },
  {
    icon: RefreshCw,
    title: "Sync",
    blurb: "Continuous state reconciliation keeps identity, memory and capabilities aligned across every world.",
  },
];

async function HubContent() {
  await connection();

  const platforms = await getPlatformsWithStatus();
  const deployments = [...getDeployments()].sort(
    (a, b) => new Date(b.deployedAt ?? b.lastSyncAt).getTime() - new Date(a.deployedAt ?? a.lastSyncAt).getTime()
  );
  const live = deployments.filter((d) => d.status === "live");
  const connected = platforms.filter((p) => p.status === "connected");
  const operational = deployments.filter((d) => d.status !== "retired");
  const synced = operational.filter((d) => d.syncStatus === "synced");
  const syncHealth = operational.length ? Math.round((synced.length / operational.length) * 100) : 100;

  return (
    <>
      {/* hero */}
      <div className="relative">
        <OrbitDecor className="right-[-40px] top-[-30px] hidden size-[380px] lg:block" />
        <PageHeader
          eyebrow="Open metaverse infrastructure"
          title={
            <>
              Metaverse <span className="text-spectrum">Deployment Network</span>
            </>
          }
          description="One console, many worlds. Carry sovereign agents into Hyperfy, Decentraland, Somnium Space and Voxels — identity, memory and capabilities intact, with continuous sync after launch."
          actions={
            <>
              <Button variant="secondary" href="/metaverse/destinations">
                Browse destinations
              </Button>
              <Button variant="primary" href="/metaverse/deployments">
                Deploy an agent
              </Button>
            </>
          }
        />
      </div>

      {/* stats */}
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Live deployments" value={live.length} sub="agents resident in-world" />
        <Stat label="Connected worlds" value={connected.length} sub={`of ${platforms.length} in catalog`} />
        <Stat label="Total deployments" value={deployments.length} sub="lifetime across the network" />
        <Stat
          label="Sync health"
          value={`${syncHealth}%`}
          delta={syncHealth === 100 ? "all clear" : undefined}
          sub={`${synced.length}/${operational.length} fully synced`}
        />
      </div>

      {/* how deployment works */}
      <Panel className="mt-12 overflow-hidden p-6 md:p-8">
        <div className="micro text-accent">How deployment works</div>
        <div className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.title} className="relative">
              {i < STEPS.length - 1 && (
                <div className="absolute left-[54px] top-[22px] hidden h-px w-[calc(100%-40px)] bg-gradient-to-r from-accent/40 to-transparent xl:block" />
              )}
              <div className="flex items-center gap-4 xl:flex-col xl:items-start">
                <span className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/10">
                  <s.icon className="size-5 text-accent" />
                </span>
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-faint">
                      step {i + 1}
                    </span>
                    <span className="font-display text-[15px] font-semibold text-ink">{s.title}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted">{s.blurb}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* platform cards */}
      <div className="mt-16 flex items-end justify-between gap-4">
        <div>
          <div className="micro mb-3 text-accent">Destination catalog</div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
            Worlds your agents can inhabit
          </h2>
        </div>
        <Button variant="ghost" size="sm" href="/metaverse/destinations" trailing={<ArrowRight className="size-3.5" />}>
          Full catalog
        </Button>
      </div>
      <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {platforms.slice(0, 3).map((p) => (
          <Link key={p.id} href="/metaverse/destinations" className="panel panel-hover group relative block p-6">
            <div className="flex items-start justify-between gap-4">
              <PlatformIcon platform={p} />
              <StatusPill status={p.status} />
            </div>
            <h3 className="mt-5 font-display text-lg font-semibold tracking-tight text-ink">{p.name}</h3>
            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">{p.description}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {p.formats.map((f) => (
                <Badge key={f} tone="outline">{f}</Badge>
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {p.chains.map((c) => (
                <ChainBadge key={c} chainId={c} />
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between border-t border-line pt-4 font-mono text-[10px] text-faint">
              <span>{p.latencyMs > 0 ? `${p.latencyMs}ms live probe` : p.status === "coming" ? "certification pending" : "not measured"}</span>
              <span className="text-muted">{p.deployments} deployments</span>
            </div>
          </Link>
        ))}
      </div>

      {/* recent deployments + CTA */}
      <div className="mt-16 grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Panel className="p-6">
          <div className="flex items-center justify-between">
            <div className="micro micro-bright">Recent deployments</div>
            <Link
              href="/metaverse/deployments"
              className="font-mono text-[10px] uppercase tracking-[0.16em] text-faint transition-colors hover:text-accent"
            >
              Open console
            </Link>
          </div>
          <div className="mt-4 divide-y divide-line/60">
            {deployments.slice(0, 5).map((d) => {
              const agent = getAgent(d.agentId);
              const platform = platforms.find((p) => p.id === d.platformId);
              return (
                <div key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-ink">
                      {agent?.name ?? "Unknown agent"}
                      <span className="ml-2 text-xs font-normal text-muted">→ {platform?.name ?? d.platformId}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-faint">
                      {d.region}
                      {d.land ? ` · ${d.land}` : ""} · {timeAgo(d.deployedAt ?? d.lastSyncAt)}
                    </div>
                  </div>
                  <MicroLabel className={d.syncStatus === "synced" ? "!text-accent" : "!text-gold"}>
                    {d.syncStatus}
                  </MicroLabel>
                  <StatusPill status={d.status} />
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel glow className="relative overflow-hidden p-8">
          <div className="step-dots pointer-events-none absolute inset-0 opacity-40" />
          <div className="relative">
            <div className="micro text-accent">Go live</div>
            <h3 className="mt-3 font-display text-2xl font-semibold tracking-tight text-ink">
              Your agents are one signature away from the open metaverse
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              Pick an owned agent, choose a destination and region — the network handles validation, conversion and
              continuous sync. Deployment receipts land on-chain.
            </p>
            <Button variant="primary" size="lg" href="/metaverse/deployments" className="mt-6" trailing={<ArrowRight className="size-4" />}>
              Open deployment console
            </Button>
            <p className="mt-5 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em] text-faint">
              {db.agents.filter((a) => a.status !== "draft").length} minted agents · {connected.length} connected worlds · ERC-721 ownership proofs
            </p>
          </div>
        </Panel>
      </div>
    </>
  );
}
