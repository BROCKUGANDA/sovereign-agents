import type { AgentCardData } from "@/components/ui/agent-card";
import { AgentCard } from "@/components/ui/agent-card";
import { cn } from "@/lib/utils";
import { RailScrollControls } from "./rail-scroll-controls";

export interface RailItem {
  agent: AgentCardData;
  creatorName?: string;
  priceEth?: number;
  listType?: "fixed" | "auction";
}

/** Horizontally scrollable rail of agent cards (server-rendered; controls are a tiny client island). */
export function AgentRail({ items, className, railId = "agent-rail" }: { items: RailItem[]; className?: string; railId?: string }) {
  if (!items.length) return null;

  return (
    <div className={cn("group/rail relative", className)}>
      <div
        id={railId}
        className="hide-scrollbar -mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pb-1"
      >
        {items.map((it) => (
          <div key={it.agent.id} className="cv-card w-[248px] shrink-0 snap-start sm:w-[272px]">
            <AgentCard
              agent={it.agent}
              creatorName={it.creatorName}
              priceEth={it.priceEth}
              listType={it.listType}
              className="h-full"
            />
          </div>
        ))}
      </div>
      <RailScrollControls railId={railId} />
    </div>
  );
}
