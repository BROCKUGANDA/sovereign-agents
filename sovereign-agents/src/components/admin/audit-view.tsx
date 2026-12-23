"use client";

import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { truncateAddress } from "@/lib/format";
import { useApi } from "@/components/dashboard/data";
import { PageHeader, Panel } from "@/components/ui/panel";
import { DataTable } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Chip, Select } from "@/components/ui/input";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { TimeAgo } from "@/components/ui/time";
import type { AuditCategory, AuditEntry, AuditSeverity } from "@/lib/types";

const CATEGORY_FILTERS: { id: AuditCategory | "all"; label: string }[] = [
  { id: "all", label: "All actions" },
  { id: "security", label: "Security" },
  { id: "contracts", label: "Contracts" },
  { id: "marketplace", label: "Marketplace" },
  { id: "users", label: "Users" },
  { id: "system", label: "System" },
];

const RANGES: Record<string, number> = { "24h": 86_400_000, "7d": 7 * 86_400_000, "30d": 30 * 86_400_000, all: Infinity };

const severityTone: Record<AuditSeverity, "cyan" | "gold" | "danger"> = {
  info: "cyan",
  warn: "gold",
  critical: "danger",
};

export function AdminAudit() {
  const [category, setCategory] = useState<string>("all");
  const [range, setRange] = useState("7d");
  /* absolute cutoff captured when the window is chosen — keeps Date.now() out of render */
  const [since, setSince] = useState<number>(0);
  useEffect(() => {
    const t = setTimeout(() => setSince(Date.now() - (RANGES["7d"] ?? 0)), 0);
    return () => clearTimeout(t);
  }, []);
  const query = category === "all" ? "/api/audit?limit=500" : `/api/audit?category=${category}&limit=500`;
  const audit = useApi<{ entries: AuditEntry[] }>(query);

  const onRangeChange = (id: string) => {
    setRange(id);
    const ms = RANGES[id];
    setSince(!ms || !Number.isFinite(ms) ? 0 : Date.now() - ms);
  };

  const rows = useMemo(() => {
    return (audit.data?.entries ?? []).filter((e) => since === 0 || new Date(e.at).getTime() >= since);
  }, [audit.data, since]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Compliance"
        title="Audit log"
        description="Append-only record of administrative actions on the platform — moderation decisions, configuration changes, API keys and operator grants."
        actions={
          <a
            href="/api/export?type=audit"
            download
            aria-label="Export the audit log as CSV"
            className="inline-flex h-10 select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-line bg-raised/80 px-5 text-sm font-medium tracking-tight text-ink backdrop-blur transition-all duration-200 hover:border-accent/45 hover:bg-edge/80 active:scale-[0.97]"
          >
            <Download className="size-4" />
            Export CSV
          </a>
        }
      />

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {CATEGORY_FILTERS.map((f) => (
            <Chip key={f.id} active={category === f.id} onClick={() => setCategory(f.id)}>
              {f.label}
            </Chip>
          ))}
        </div>
        <div className="w-full lg:w-52">
          <Select value={range} onChange={(e) => onRangeChange(e.target.value)} aria-label="Time range">
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="all">All time</option>
          </Select>
        </div>
      </div>

      {audit.loading && !audit.data ? (
        <Panel className="p-4">
          <SkeletonRows count={6} />
        </Panel>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No audit entries in this range"
          body="Administrative actions — moderation decisions, fee changes, feature-flag updates, API keys and operator grants — will appear here."
        />
      ) : (
        <div className="scroll-region" tabIndex={0} role="region" aria-label="Audit log table — scroll horizontally to see all columns">
          <DataTable
            empty="No audit entries in this range"
            rows={rows}
            columns={[
              {
                key: "actor",
                label: "Actor",
                render: (r: AuditEntry) => (
                  <span className="font-mono text-xs text-muted" title={r.actor}>
                    {r.actor.startsWith("0x") ? truncateAddress(r.actor) : r.actor}
                  </span>
                ),
              },
              {
                key: "action",
                label: "Action",
                render: (r: AuditEntry) => <span className="text-sm font-medium text-ink">{r.action}</span>,
              },
              {
                key: "target",
                label: "Target",
                render: (r: AuditEntry) => <span className="font-mono text-[11px] text-muted">{r.target}</span>,
              },
              {
                key: "category",
                label: "Domain",
                render: (r: AuditEntry) => <Badge tone="outline">{r.category}</Badge>,
              },
              {
                key: "time",
                label: "When",
                render: (r: AuditEntry) => <TimeAgo at={r.at} className="font-mono text-[11px] text-faint" />,
              },
              {
                key: "severity",
                label: "Severity",
                render: (r: AuditEntry) => <Badge tone={severityTone[r.severity] ?? "cyan"}>{r.severity}</Badge>,
              },
            ]}
          />
        </div>
      )}

      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
        {rows.length} entries in view · append-only log · admin changes recorded on write
      </p>
    </div>
  );
}
