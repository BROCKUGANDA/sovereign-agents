import type { Metadata } from "next";
import { getAgents, getCreators } from "@/lib/db";
import { PageHeader } from "@/components/ui/panel";
import { CompareView } from "@/components/discovery/compare-view";
import { Reveal } from "@/components/discovery/reveal";

export const dynamic = "force-dynamic";


export const metadata: Metadata = {
  title: "Compare Agents",
  description:
    "Line up to four sovereign agents side by side — stats, capabilities, pricing and runtime in one comparison bench.",
};

/* ── comparison bench — server page fetches the pools, the client
   view filters them down to the device-local compare selection ── */

export default function ComparePage() {
  const agents = getAgents();
  const creators = getCreators();

  return (
    <div className="mx-auto max-w-7xl px-6 pb-24 pt-28 md:pt-32">
      <Reveal>
        <PageHeader
          eyebrow="Discovery · comparison bench"
          title={
            <>
              Compare <span className="text-spectrum">agents</span>
            </>
          }
          description="Up to four sovereign identities on one bench. Every stat row crowns its best value — capabilities, pricing and runtime line up beneath for the full picture."
        />
      </Reveal>

      <Reveal delay={0.08} className="mt-10">
        <CompareView agents={agents} creators={creators} />
      </Reveal>
    </div>
  );
}
