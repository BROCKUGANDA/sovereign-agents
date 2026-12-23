import { notFound } from "next/navigation";
import { getAgent } from "@/lib/db";
import { StudioNav } from "@/components/studio/studio-nav";
import { RuntimeVault } from "@/components/studio/runtime-vault";
import { RuntimeConnectionPanel } from "@/components/studio/runtime-connection";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  return { title: agent ? `${agent.name} — Runtime` : "Studio" };
}

export default async function StudioRuntimePage({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  const agent = getAgent(agentId);
  if (!agent) notFound();
  return (
    <>
      <StudioNav agent={agent} />
      <div className="mx-auto max-w-5xl space-y-6 px-6 pb-24 pt-10">
        <RuntimeConnectionPanel agent={agent} />
        <RuntimeVault agent={agent} />
      </div>
    </>
  );
}
