import { Suspense } from "react";
import { connection } from "next/server";
import { getAgents, getDeployments } from "@/lib/db";
import { getPlatformsWithStatus } from "@/lib/metaverse/status";
import { Skeleton } from "@/components/ui/panel";
import { DeploymentsConsole } from "@/components/metaverse/deployments-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Deployment Console — Metaverse Deployment Network",
  description:
    "Deploy sovereign agents across the open metaverse and manage every live presence — sync state, health checks, pause, resume and retire, all with on-chain receipts.",
};

export default function DeploymentsPage() {
  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <Suspense fallback={<ConsoleFallback />}>
        <ConsoleContent />
      </Suspense>
    </div>
  );
}

function ConsoleFallback() {
  return (
    <div aria-busy="true" aria-label="Loading deployment console">
      <Skeleton className="h-3 w-48" />
      <Skeleton className="mt-5 h-14 w-full max-w-lg" />
      <Skeleton className="mt-4 h-4 max-w-xl" />
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[104px]" />
        ))}
      </div>
      <Skeleton className="mt-10 h-96" />
    </div>
  );
}

async function ConsoleContent() {
  await connection();
  const deployments = [...getDeployments()].sort(
    (a, b) => new Date(b.deployedAt ?? b.lastSyncAt).getTime() - new Date(a.deployedAt ?? a.lastSyncAt).getTime()
  );
  return (
    <DeploymentsConsole
      deployments={deployments}
      agents={getAgents()}
      platforms={await getPlatformsWithStatus()}
    />
  );
}
