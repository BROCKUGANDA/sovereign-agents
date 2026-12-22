import type { VersionEntry } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";

/* ── versions panel ─────────────────────────────────────
   Receives the server-fetched getVersions(agentId) result
   and renders it as a release timeline: version chip, notes
   and a formatted date, newest first. */

export function VersionsPanel({ versions, agentName }: { versions: VersionEntry[]; agentName: string }) {
  if (versions.length === 0) {
    return (
      <EmptyState
        title="No version history"
        body={`${agentName} has not shipped any recorded updates — the genesis release stands alone.`}
      />
    );
  }

  return (
    <Panel className="p-6">
      <div className="micro mb-6 text-faint">
        release timeline · {versions.length} {versions.length === 1 ? "version" : "versions"} · newest first
      </div>
      <ol className="relative">
        {versions.map((v, i) => (
          <li key={v.id} className="relative flex gap-4 pb-7 last:pb-0">
            {i < versions.length - 1 && (
              <div
                className="absolute left-[13px] top-8 h-full w-px bg-gradient-to-b from-line to-transparent"
                aria-hidden
              />
            )}
            <span
              className="z-10 flex size-7 shrink-0 items-center justify-center rounded-full border border-violet/40 bg-violet/10 font-mono text-[10px] text-violet"
              aria-hidden
            >
              ◆
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="violet">v{v.version}</Badge>
                {i === 0 && <Badge tone="accent">latest</Badge>}
                <span className="ml-auto font-mono text-[10px] text-faint">{formatDate(v.at)}</span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{v.notes}</p>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
