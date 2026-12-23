import { Panel } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import type { AgentReputation } from "@/lib/reputation";

/** Renders the deterministic, explainable reputation breakdown. */
export function ReputationCard({ reputation, compact }: { reputation: AgentReputation; compact?: boolean }) {
  const tone = reputation.score >= 680 ? "accent" : reputation.score >= 340 ? "cyan" : "gold";
  return (
    <Panel className="p-5" data-testid="reputation-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="micro text-accent">Algorithmic reputation</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="font-display text-3xl font-semibold tracking-tight text-ink">{reputation.score}</span>
            <span className="font-mono text-xs text-faint">/ 1000</span>
            <Badge tone={tone}>{reputation.grade}</Badge>
          </div>
        </div>
        <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-faint">algo v{reputation.version}</span>
      </div>

      <div className="mt-4 space-y-2.5">
        {reputation.components.map((c) => (
          <div key={c.key}>
            <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.12em]">
              <span className="text-muted">{c.label}</span>
              <span className="tabular-nums text-ink">
                {c.score}
                <span className="text-faint"> · {Math.round(c.weight * 100)}%</span>
              </span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-spectrum" style={{ width: `${c.score}%` }} />
            </div>
          </div>
        ))}
      </div>

      {!compact && <p className="mt-4 border-t border-line pt-3 text-[10px] leading-relaxed text-faint">{reputation.disclaimer}</p>}
    </Panel>
  );
}
