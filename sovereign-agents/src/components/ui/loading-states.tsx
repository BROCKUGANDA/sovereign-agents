import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * THE LIVING CONSTELLATION loading language.
 * Obsidian panels, orbital rings, aurora-tinted shimmer bars and technical
 * micro-labels — used by route-level loading.tsx files and client data views.
 */

const SHIMMER_STYLE: CSSProperties = {
  backgroundImage:
    "linear-gradient(100deg, color-mix(in srgb, var(--color-raised) 82%, transparent) 20%, color-mix(in srgb, var(--color-accent) 14%, transparent) 42%, color-mix(in srgb, var(--color-violet) 16%, transparent) 56%, color-mix(in srgb, var(--color-raised) 82%, transparent) 80%)",
  backgroundSize: "200% 100%",
};

export function ConstellationOrb({ size = 56, className, tone = "accent" }: { size?: number; className?: string; tone?: "accent" | "gold" | "violet" }) {
  const ring = tone === "gold" ? "border-gold/40" : tone === "violet" ? "border-violet/40" : "border-cyanx/35";
  const core = tone === "gold" ? "var(--color-gold)" : tone === "violet" ? "var(--color-violet)" : "var(--color-accent)";
  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }} aria-hidden="true">
      <div className="absolute inset-0 rounded-full border border-line" />
      <div className={cn("absolute inset-[10%] rounded-full border border-dashed animate-spin motion-reduce:animate-none", ring)} style={{ animationDuration: "11s", animationDirection: "reverse" }} />
      <div className={cn("absolute inset-[26%] rounded-full border animate-spin motion-reduce:animate-none", ring)} style={{ animationDuration: "6.5s" }} />
      <div className="absolute inset-0 animate-spin motion-reduce:animate-none" style={{ animationDuration: "8s" }}>
        <span className="absolute left-1/2 top-0 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ backgroundColor: core, boxShadow: `0 0 10px ${core}` }} />
        <span className="absolute bottom-0 left-1/2 size-1 -translate-x-1/2 translate-y-1/2 rounded-full bg-cyanx" />
      </div>
      <div
        className="absolute inset-[37%] rounded-full opacity-80 animate-pulse motion-reduce:animate-none"
        style={{ background: `radial-gradient(circle at 35% 30%, ${core}, var(--color-cyanx) 55%, transparent 78%)` }}
      />
    </div>
  );
}

export function ShimmerBar({ className, tone = "accent" }: { className?: string; tone?: "accent" | "gold" | "plain" }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-shimmer rounded-lg border border-line/50 motion-reduce:animate-none", tone === "gold" && "opacity-80", tone === "plain" && "opacity-60", className)}
      style={tone === "gold" ? { ...SHIMMER_STYLE, backgroundImage: SHIMMER_STYLE.backgroundImage?.toString().replaceAll("var(--color-accent)", "var(--color-gold)") } : SHIMMER_STYLE}
    />
  );
}

export function ConstellationLoader({
  label = "Synchronising constellation",
  detail,
  compact = false,
  className,
}: {
  label?: string;
  detail?: string;
  compact?: boolean;
  className?: string;
}) {
  if (compact) {
    return (
      <div role="status" aria-live="polite" className={cn("flex items-center gap-3", className)}>
        <ConstellationOrb size={30} />
        <div className="min-w-0">
          <div className="font-display text-sm font-medium text-ink">{label}</div>
          {detail && <div className="text-[11px] text-faint">{detail}</div>}
        </div>
      </div>
    );
  }
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      <div className="relative mb-5">
        <div className="pointer-events-none absolute inset-0 -z-10 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-accent)_22%,transparent),transparent_70%)] blur-xl" aria-hidden="true" />
        <ConstellationOrb size={72} />
      </div>
      <div className="micro text-accent">loading</div>
      <div className="mt-1.5 font-display text-lg font-semibold tracking-tight text-ink">{label}</div>
      {detail && <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-muted">{detail}</p>}
      <div className="mt-5 flex items-center gap-1.5" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-1.5 rounded-full bg-accent/70 animate-pulse motion-reduce:animate-none" style={{ animationDelay: `${i * 180}ms` }} />
        ))}
      </div>
      <span className="sr-only">{label}{detail ? ` — ${detail}` : ""}</span>
    </div>
  );
}

export function RouteLoading({
  label,
  detail,
  children,
  className,
}: {
  label: string;
  detail?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={cn("mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32", className)}>
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="w-full max-w-2xl space-y-3">
          <ShimmerBar className="h-2.5 w-36" />
          <ShimmerBar className="h-10 w-3/4 max-w-lg" />
          <ShimmerBar className="h-4 w-full" />
          <ShimmerBar className="h-4 w-2/3" />
        </div>
        <div className="hidden items-center gap-3 sm:flex">
          <ConstellationOrb size={48} />
          <div>
            <div className="micro text-accent">loading</div>
            <div className="mt-0.5 max-w-[180px] font-display text-sm font-medium text-ink">{label}</div>
          </div>
        </div>
      </div>
      {children}
      <span className="sr-only">{label}{detail ? ` — ${detail}` : ""}</span>
    </div>
  );
}

function StateCard({ children, className, glow }: { children: ReactNode; className?: string; glow?: boolean }) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-raised/40 to-obsidian/80 p-5 backdrop-blur-sm", glow && "shadow-[0_0_60px_-28px_rgba(46,230,168,0.35)]", className)}>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/30 to-transparent" aria-hidden="true" />
      {children}
    </div>
  );
}

export function GenesisOverviewSkeleton() {
  return (
    <RouteLoading label="Synchronising genesis records" detail="Resolving tier policies, supply counters and manifestation history">
      <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <StateCard key={i} className="min-h-[210px]">
            <div className="flex items-start justify-between gap-3">
              <ShimmerBar className="size-11 rounded-xl" tone={i % 2 ? "gold" : "accent"} />
              <div className="space-y-2 text-right">
                <ShimmerBar className="ml-auto h-2.5 w-14" tone="plain" />
                <ShimmerBar className="ml-auto h-5 w-20" />
              </div>
            </div>
            <ShimmerBar className="mt-5 h-5 w-1/2" />
            <ShimmerBar className="mt-3 h-3 w-full" tone="plain" />
            <ShimmerBar className="mt-2 h-3 w-4/5" tone="plain" />
            <div className="mt-5 flex gap-2">
              <ShimmerBar className="h-5 w-20 rounded-full" tone="plain" />
              <ShimmerBar className="h-5 w-24 rounded-full" tone="plain" />
            </div>
          </StateCard>
        ))}
      </div>
      <div className="mt-14 flex items-end justify-between gap-3">
        <div className="w-full max-w-sm space-y-2">
          <ShimmerBar className="h-2.5 w-28" />
          <ShimmerBar className="h-8 w-64" />
        </div>
        <ConstellationLoader compact label="Manifestation log" className="hidden sm:flex" />
      </div>
      <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <StateCard key={i} className="p-0">
            <ShimmerBar className="aspect-[5/4] w-full rounded-none border-0" />
            <div className="space-y-2 p-4">
              <ShimmerBar className="h-4 w-2/3" />
              <ShimmerBar className="h-3 w-1/2" tone="plain" />
              <div className="flex justify-between pt-2">
                <ShimmerBar className="h-4 w-16 rounded-full" tone="plain" />
                <ShimmerBar className="h-4 w-20" tone="plain" />
              </div>
            </div>
          </StateCard>
        ))}
      </div>
    </RouteLoading>
  );
}

export function ArenaOverviewSkeleton() {
  return (
    <RouteLoading label="Calibrating the Arena" detail="Loading worlds, verified challenges, ratings and evaluator state">
      <div className="mt-10 grid gap-3 md:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <StateCard key={i} className="p-3.5">
            <div className="flex items-center gap-2">
              <ShimmerBar className="size-5 rounded-full" tone={i === 0 ? "gold" : "accent"} />
              <ShimmerBar className="h-3 w-20" />
            </div>
            <ShimmerBar className="mt-3 h-2.5 w-full" tone="plain" />
            <ShimmerBar className="mt-1.5 h-2.5 w-4/5" tone="plain" />
          </StateCard>
        ))}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <StateCard key={i} className="min-h-[104px]">
            <ShimmerBar className="h-2.5 w-20" tone="plain" />
            <ShimmerBar className="mt-3 h-7 w-14" />
            <ShimmerBar className="mt-2 h-2.5 w-16" tone="plain" />
          </StateCard>
        ))}
      </div>
      <div className="mt-12 grid gap-6 xl:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          <StateCard key={i} glow={i === 0} className="min-h-[250px]">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-2">
                <ShimmerBar className="h-2.5 w-32" />
                <ShimmerBar className="h-7 w-52" />
              </div>
              <ShimmerBar className="h-5 w-24 rounded-full" tone="gold" />
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 4 }, (_, j) => (
                <div key={j} className="space-y-2">
                  <ShimmerBar className="h-2.5 w-14" tone="plain" />
                  <ShimmerBar className="h-10 w-full" />
                </div>
              ))}
            </div>
            <div className="mt-5 flex items-center gap-3">
              <ShimmerBar className="h-10 w-40 rounded-xl" />
              <ConstellationLoader compact label="Preparing execution" className="sm:hidden" />
            </div>
          </StateCard>
        ))}
      </div>
      <div className="mt-14 space-y-2">
        <ShimmerBar className="h-2.5 w-24" tone="plain" />
        <ShimmerBar className="h-8 w-72" />
      </div>
      <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <StateCard key={i} className="min-h-[220px]">
            <div className="flex items-center justify-between">
              <ShimmerBar className="size-11 rounded-xl" tone={i % 2 ? "gold" : "accent"} />
              <ShimmerBar className="h-2.5 w-12" tone="plain" />
            </div>
            <ShimmerBar className="mt-4 h-5 w-2/3" />
            <ShimmerBar className="mt-3 h-3 w-full" tone="plain" />
            <ShimmerBar className="mt-2 h-3 w-5/6" tone="plain" />
            <ShimmerBar className="mt-2 h-3 w-3/4" tone="plain" />
            <div className="mt-5 flex gap-2">
              <ShimmerBar className="h-8 w-24 rounded-lg" />
              <ShimmerBar className="h-8 w-24 rounded-lg" tone="plain" />
            </div>
          </StateCard>
        ))}
      </div>
    </RouteLoading>
  );
}

export function PassportSkeleton() {
  return (
    <RouteLoading label="Reconstructing Agent Passport" detail="Reading genesis, verified credentials, versions and ownership history">
      <StateCard glow className="mt-6 p-6 md:p-8">
        <div className="grid gap-6 md:grid-cols-[200px_1fr_auto] md:items-center">
          <ShimmerBar className="aspect-square w-full max-w-[200px] rounded-2xl" />
          <div className="space-y-3">
            <div className="flex gap-2">
              <ShimmerBar className="h-5 w-24 rounded-full" tone="gold" />
              <ShimmerBar className="h-5 w-20 rounded-full" tone="plain" />
              <ShimmerBar className="h-5 w-24 rounded-full" tone="plain" />
            </div>
            <ShimmerBar className="h-12 w-2/3" />
            <ShimmerBar className="h-4 w-1/2" tone="plain" />
            <div className="flex flex-wrap gap-3 pt-1">
              <ShimmerBar className="h-3 w-24" tone="plain" />
              <ShimmerBar className="h-3 w-32" tone="plain" />
              <ShimmerBar className="h-3 w-28" tone="plain" />
            </div>
          </div>
          <div className="flex flex-col items-start gap-2 md:items-end">
            <ShimmerBar className="size-14 rounded-xl" tone={toneForIndex(0)} />
            <ShimmerBar className="h-5 w-28 rounded-full" tone="plain" />
          </div>
        </div>
      </StateCard>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <StateCard key={i} className="min-h-[220px]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShimmerBar className="size-5 rounded-md" tone="accent" />
                <ShimmerBar className="h-5 w-36" />
              </div>
              <ShimmerBar className="h-2.5 w-20" tone="plain" />
            </div>
            <div className="mt-5 space-y-2.5">
              <ShimmerBar className="h-3 w-full" tone="plain" />
              <ShimmerBar className="h-3 w-5/6" tone="plain" />
              <ShimmerBar className="h-3 w-2/3" tone="plain" />
            </div>
            <div className="mt-5 grid grid-cols-3 gap-3">
              {Array.from({ length: 3 }, (_, j) => (
                <div key={j} className="rounded-xl border border-line bg-obsidian/50 p-3">
                  <ShimmerBar className="h-2.5 w-14" tone="plain" />
                  <ShimmerBar className="mt-2 h-5 w-10" />
                </div>
              ))}
            </div>
          </StateCard>
        ))}
      </div>
    </RouteLoading>
  );
}

function toneForIndex(i: number): "accent" | "gold" {
  return i % 2 === 0 ? "accent" : "gold";
}

export function ForgeReviewSkeleton() {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="grid gap-8 lg:grid-cols-[1.05fr_1fr]">
      <div className="space-y-6">
        <StateCard className="min-h-[420px] p-0 md:min-h-[480px]">
          <div className="flex h-full min-h-[420px] items-center justify-center md:min-h-[480px]">
            <div className="flex flex-col items-center gap-4">
              <ConstellationOrb size={84} />
              <ShimmerBar className="h-3 w-32" tone="plain" />
            </div>
          </div>
        </StateCard>
        <StateCard>
          <div className="flex gap-4">
            <ShimmerBar className="size-20 shrink-0 rounded-xl" />
            <div className="flex-1 space-y-2.5">
              <ShimmerBar className="h-5 w-1/2" />
              <ShimmerBar className="h-3 w-2/3" tone="plain" />
              <div className="flex gap-2 pt-2">
                <ShimmerBar className="h-4 w-16 rounded-full" tone="plain" />
                <ShimmerBar className="h-4 w-20 rounded-full" tone="plain" />
              </div>
            </div>
          </div>
        </StateCard>
      </div>
      <div className="space-y-6">
        <StateCard glow>
          <div className="flex items-center justify-between">
            <ShimmerBar className="h-2.5 w-28" />
            <ShimmerBar className="h-2.5 w-10" tone="plain" />
          </div>
          <div className="mt-5 space-y-2.5">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
                <ShimmerBar className="size-6 shrink-0 rounded-full" tone={i === 5 ? "gold" : "accent"} />
                <div className="flex-1 space-y-1.5">
                  <ShimmerBar className="h-3 w-32" />
                  <ShimmerBar className="h-2.5 w-44" tone="plain" />
                </div>
              </div>
            ))}
          </div>
        </StateCard>
        <StateCard>
          <div className="flex items-center justify-between">
            <ShimmerBar className="h-2.5 w-32" />
            <ConstellationLoader compact label="Preparing mint" className="ml-auto" />
          </div>
          <div className="mt-5 space-y-3 rounded-xl border border-line bg-obsidian/50 p-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex justify-between gap-4">
                <ShimmerBar className="h-3 w-20" tone="plain" />
                <ShimmerBar className="h-3 w-28" />
              </div>
            ))}
          </div>
          <ShimmerBar className="mt-5 h-11 w-full rounded-xl" />
        </StateCard>
      </div>
    </div>
  );
}

export function AdminGenesisSkeleton() {
  return (
    <RouteLoading label="Loading Genesis Control Center" detail="Fetching collections, blueprint templates, mint lifecycles and audit events" className="max-w-6xl">
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <StateCard key={i}>
            <ShimmerBar className="h-2.5 w-24" tone="plain" />
            <ShimmerBar className="mt-3 h-7 w-14" />
            <ShimmerBar className="mt-2 h-2.5 w-24" tone="plain" />
          </StateCard>
        ))}
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          <StateCard key={i} className="min-h-[220px]">
            <div className="flex items-center gap-2">
              <ShimmerBar className="size-4" tone="accent" />
              <ShimmerBar className="h-2.5 w-40" />
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {Array.from({ length: 4 }, (_, j) => (
                <div key={j} className="space-y-2">
                  <ShimmerBar className="h-2.5 w-16" tone="plain" />
                  <ShimmerBar className="h-9 w-full" />
                </div>
              ))}
            </div>
            <ShimmerBar className="mt-4 h-8 w-32 rounded-lg" />
          </StateCard>
        ))}
      </div>
      <StateCard className="mt-6">
        <ShimmerBar className="h-2.5 w-32" />
        <div className="mt-4 space-y-2.5">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center justify-between gap-4 border-b border-line/60 pb-2.5 last:border-0">
              <ShimmerBar className="h-3 w-40" />
              <ShimmerBar className="h-3 w-24" tone="plain" />
              <ShimmerBar className="hidden h-3 w-28 sm:block" tone="plain" />
              <ShimmerBar className="h-4 w-14 rounded-full" tone="plain" />
            </div>
          ))}
        </div>
      </StateCard>
    </RouteLoading>
  );
}

export function MarketplaceSkeleton() {
  return (
    <RouteLoading label="Opening the Sovereign Exchange" detail="Loading live listings, auctions and verified performance summaries">
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <StateCard key={i} className="min-h-[104px]">
            <ShimmerBar className="h-2.5 w-24" tone="plain" />
            <ShimmerBar className="mt-3 h-7 w-24" />
            <ShimmerBar className="mt-2 h-2.5 w-28" tone="plain" />
          </StateCard>
        ))}
      </div>
      <StateCard className="mt-10 min-h-[190px]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <ShimmerBar className="h-2.5 w-28" tone="plain" />
            <ShimmerBar className="h-7 w-64" />
          </div>
          <ConstellationLoader compact label="Streaming listings" />
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <ShimmerBar key={i} className="h-11 w-full rounded-xl" tone={i === 1 ? "gold" : "plain"} />
          ))}
        </div>
      </StateCard>
      <div className="mt-12 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <StateCard key={i} className="p-0">
            <ShimmerBar className="aspect-[5/4] w-full rounded-none border-0" />
            <div className="space-y-3 p-4">
              <div className="flex justify-between gap-3">
                <ShimmerBar className="h-5 w-1/2" />
                <ShimmerBar className="h-5 w-16 rounded-full" tone={i % 2 ? "gold" : "accent"} />
              </div>
              <ShimmerBar className="h-3 w-2/3" tone="plain" />
              <div className="flex justify-between gap-2 pt-1">
                <ShimmerBar className="h-4 w-20 rounded-full" tone="plain" />
                <ShimmerBar className="h-4 w-20 rounded-full" tone="plain" />
              </div>
            </div>
          </StateCard>
        ))}
      </div>
    </RouteLoading>
  );
}
