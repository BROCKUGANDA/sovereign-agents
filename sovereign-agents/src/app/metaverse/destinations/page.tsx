import { Suspense } from "react";
import { connection } from "next/server";
import { getDeployments, getPlatforms } from "@/lib/db";
import { PageHeader, Skeleton } from "@/components/ui/panel";
import { DestinationsClient } from "@/components/metaverse/destinations-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Destinations — Metaverse Deployment Network",
  description:
    "The full catalog of open metaverse destinations supported by the Sovereign deployment network — formats, chains, latency and adapter status for every world.",
};

export default function DestinationsPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <PageHeader
        eyebrow="Metaverse deployment network"
        title={
          <>
            Destination <span className="text-spectrum">catalog</span>
          </>
        }
        description="Every world the network can reach. Connect adapters, inspect format pipelines and compare latency before you commit an agent to a land parcel."
      />
      <Suspense fallback={<DestinationsFallback />}>
        <DestinationsContent />
      </Suspense>
    </div>
  );
}

function DestinationsFallback() {
  return (
    <div aria-busy="true" aria-label="Loading destinations" className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Skeleton key={i} className="h-96" />
      ))}
    </div>
  );
}

async function DestinationsContent() {
  await connection();
  const platforms = getPlatforms();
  const deployments = getDeployments();
  /* keep deployment counts honest with live console activity */
  const counts = new Map<string, number>();
  for (const d of deployments) counts.set(d.platformId, (counts.get(d.platformId) ?? 0) + 1);
  const enriched = platforms.map((p) =>
    counts.has(p.id) ? { ...p, deployments: Math.max(p.deployments, counts.get(p.id)!) } : p
  );
  return <DestinationsClient platforms={enriched} />;
}
