import { ConstellationLoader, ForgeReviewSkeleton } from "@/components/ui/loading-states";

export default function ForgeReviewLoading() {
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="micro text-accent">final preflight</div>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink md:text-4xl">Review &amp; mint</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">Aligning the agent vessel with the genesis policy and voucher signer.</p>
        </div>
        <ConstellationLoader compact label="Loading forge state" detail="Draft · genesis origin · tier policy" />
      </div>
      <ForgeReviewSkeleton />
    </div>
  );
}
