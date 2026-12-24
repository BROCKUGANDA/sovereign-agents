import { Suspense } from "react";
import { connection } from "next/server";
import { getPlatformsWithStatus } from "@/lib/metaverse/status";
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
  /* deployment counts come from real deployment records; live probe fills
     status/latency from the platform's public API (cached 20s). */
  const platforms = await getPlatformsWithStatus();
  return <DestinationsClient platforms={platforms} />;
}
