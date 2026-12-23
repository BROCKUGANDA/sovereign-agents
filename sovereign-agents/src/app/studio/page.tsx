import { getAgents } from "@/lib/db";
import { StudioLanding, type StudioUpdate } from "@/components/studio/studio-landing";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Living Agent Studio",
  description:
    "The operating console for minted agents — recalibrate vessels in the 3D workshop, bind runtimes, equip assets and manage operator permissions.",
};

export default function StudioPage() {
  const agents = getAgents().filter((a) => a.status !== "draft");

  const updates: StudioUpdate[] = agents
    .flatMap((a) =>
      a.provenance
        .filter((p) => p.type === "updated")
        .map((p) => ({
          id: p.id,
          at: p.at,
          detail: p.detail ?? p.title,
          actor: p.actor ?? a.owner,
          agentId: a.id,
          agentName: a.name,
        }))
    )
    .sort((x, y) => +new Date(y.at) - +new Date(x.at))
    .slice(0, 10);

  return <StudioLanding agents={agents} updates={updates} />;
}
