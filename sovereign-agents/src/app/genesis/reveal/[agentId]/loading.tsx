import { ConstellationOrb, RouteLoading, ShimmerBar } from "@/components/ui/loading-states";

export default function RevealLoading() {
  return (
    <RouteLoading label="Preparing genesis presentation" detail="Verifying the mint record and loading the tier-specific manifestation profile">
      <div className="mt-10 grid gap-8 lg:grid-cols-[1.05fr_1fr]">
        <div className="space-y-4">
          <div className="relative flex aspect-square w-full max-w-[560px] items-center justify-center overflow-hidden rounded-3xl border border-line bg-obsidian">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/50 to-transparent" aria-hidden="true" />
            <div className="flex flex-col items-center gap-4">
              <ConstellationOrb size={108} />
              <div className="micro text-accent">manifestation</div>
              <ShimmerBar className="h-2.5 w-36" tone="plain" />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <ShimmerBar className="h-8 w-28 rounded-lg" />
            <ShimmerBar className="h-8 w-24 rounded-lg" tone="plain" />
            <ShimmerBar className="h-8 w-24 rounded-lg" tone="plain" />
          </div>
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 6 }, (_, i) => (
              <ShimmerBar key={i} className="h-6 w-24 rounded-full" tone="plain" />
            ))}
          </div>
        </div>
        <div className="space-y-5">
          <div className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-raised/40 to-obsidian/80 p-6">
            <div className="flex items-center gap-3">
              <ShimmerBar className="size-12 rounded-xl" tone="gold" />
              <div className="space-y-2">
                <ShimmerBar className="h-2.5 w-28" tone="plain" />
                <ShimmerBar className="h-5 w-36" />
              </div>
              <ShimmerBar className="ml-auto h-5 w-20 rounded-full" tone="plain" />
            </div>
            <ShimmerBar className="mt-6 h-10 w-3/4" />
            <ShimmerBar className="mt-3 h-4 w-1/2" tone="plain" />
            <div className="mt-6 grid grid-cols-2 gap-4">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="space-y-2">
                  <ShimmerBar className="h-2.5 w-16" tone="plain" />
                  <ShimmerBar className="h-4 w-28" />
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-obsidian/50 p-6">
            <ShimmerBar className="h-2.5 w-40" tone="plain" />
            <div className="mt-4 flex flex-wrap gap-2">
              {Array.from({ length: 5 }, (_, i) => (
                <ShimmerBar key={i} className="h-7 w-24 rounded-lg" tone="plain" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </RouteLoading>
  );
}
