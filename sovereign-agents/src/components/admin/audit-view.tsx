"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { truncateAddress } from "@/lib/format";
import { PageHeader } from "@/components/ui/panel";
import { DataTable } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Chip, Select } from "@/components/ui/input";

type Severity = "info" | "warn" | "critical";
type Category = "security" | "contracts" | "marketplace" | "users" | "system";

interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  target: string;
  minutesAgo: number;
  severity: Severity;
  category: Category;
}

/* pure relative label — no current-time reads during render */
function relLabel(minutes: number): string {
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${Math.floor(minutes)}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
}

const ENTRIES: AuditEntry[] = [
  { id: "au-01", actor: "0x7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2", action: "Minting paused", target: "Sovereign Identity", minutesAgo: 18, severity: "critical", category: "contracts" },
  { id: "au-02", actor: "0x7C3F1924a5D8e01B7fA4c6E902dD3B1a8F5c04E2", action: "Fee updated", target: "Fee Router · 2.5% → 2.0%", minutesAgo: 42, severity: "warn", category: "contracts" },
  { id: "au-03", actor: "admin@sovereign.xyz", action: "User verified", target: "Vega Studios", minutesAgo: 95, severity: "info", category: "users" },
  { id: "au-04", actor: "admin@sovereign.xyz", action: "User suspended", target: "Orbit Analytics", minutesAgo: 160, severity: "warn", category: "users" },
  { id: "au-05", actor: "deploy-bot@sovereign.xyz", action: "Contract deployed", target: "License Registry v2.1", minutesAgo: 240, severity: "info", category: "contracts" },
  { id: "au-06", actor: "admin@sovereign.xyz", action: "Listing cancelled", target: "ls-4821", minutesAgo: 320, severity: "warn", category: "marketplace" },
  { id: "au-07", actor: "admin@sovereign.xyz", action: "API key rotated", target: "sk_live_…abc123", minutesAgo: 410, severity: "info", category: "security" },
  { id: "au-08", actor: "ops@sovereign.xyz", action: "Feature flag toggled", target: "creator verification → on", minutesAgo: 560, severity: "info", category: "system" },
  { id: "au-09", actor: "admin@sovereign.xyz", action: "License revoked", target: "lc-4 · ag-vega", minutesAgo: 700, severity: "warn", category: "marketplace" },
  { id: "au-10", actor: "ops@sovereign.xyz", action: "Webhook tested", target: "Hyperverse adapter", minutesAgo: 880, severity: "info", category: "system" },
  { id: "au-11", actor: "0x2Fa1c8D3b6E04a97c5D8f1B0e4A3c7D9e2F5b8C1", action: "Role granted", target: "moderator → 0x5A9c…1F5", minutesAgo: 1180, severity: "critical", category: "security" },
  { id: "au-12", actor: "ops@sovereign.xyz", action: "Payout executed", target: "4.82 ETH → 0x8E5b…f8B3", minutesAgo: 1440, severity: "info", category: "marketplace" },
  { id: "au-13", actor: "ops@sovereign.xyz", action: "Adapter disconnected", target: "Somnium Space (recertification)", minutesAgo: 2100, severity: "warn", category: "system" },
  { id: "au-14", actor: "admin@sovereign.xyz", action: "Export generated", target: "audit_2025_q3.jsonl", minutesAgo: 2900, severity: "info", category: "system" },
  { id: "au-15", actor: "deploy-bot@sovereign.xyz", action: "Indexer reindexed", target: "blocks 19.8M → 20.1M", minutesAgo: 4300, severity: "info", category: "system" },
];

const CATEGORY_FILTERS: { id: Category | "all"; label: string }[] = [
  { id: "all", label: "All actions" },
  { id: "security", label: "Security" },
  { id: "contracts", label: "Contracts" },
  { id: "marketplace", label: "Marketplace" },
  { id: "users", label: "Users" },
  { id: "system", label: "System" },
];

const RANGES: Record<string, number> = { "24h": 1440, "7d": 10080, "30d": 43200, all: Infinity };

const severityTone: Record<Severity, "cyan" | "gold" | "danger"> = {
  info: "cyan",
  warn: "gold",
  critical: "danger",
};

export function AdminAudit() {
  const [category, setCategory] = useState<string>("all");
  const [range, setRange] = useState("7d");

  const rows = useMemo(() => {
    const cutoff = RANGES[range] ?? Infinity;
    return ENTRIES.filter((e) => e.minutesAgo <= cutoff && (category === "all" || e.category === category));
  }, [category, range]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Compliance"
        title="Audit log"
        description="Append-only, hash-chained record of every administrative action on the platform."
        actions={
          <a
            href="/api/export?type=audit"
            download
            aria-label="Export the moderation audit log as CSV"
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
          <Select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Time range">
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="all">All time</option>
          </Select>
        </div>
      </div>

      <div className="scroll-region" tabIndex={0} role="region" aria-label="Audit log table — scroll horizontally to see all columns">
        <DataTable
          empty="No audit entries in this range"
          rows={rows}
          columns={[
          {
            key: "actor",
            label: "Actor",
            render: (r: (typeof rows)[number]) =>
              r.actor.includes("@") ? (
                <span className="font-mono text-xs text-cyanx">{r.actor}</span>
              ) : (
                <span className="font-mono text-xs text-muted" title={r.actor}>
                  {truncateAddress(r.actor)}
                </span>
              ),
          },
          {
            key: "action",
            label: "Action",
            render: (r: (typeof rows)[number]) => <span className="text-sm font-medium text-ink">{r.action}</span>,
          },
          {
            key: "target",
            label: "Target",
            render: (r: (typeof rows)[number]) => <span className="font-mono text-[11px] text-muted">{r.target}</span>,
          },
          {
            key: "category",
            label: "Domain",
            render: (r: (typeof rows)[number]) => <Badge tone="outline">{r.category}</Badge>,
          },
          {
            key: "time",
            label: "When",
            render: (r: (typeof rows)[number]) => <span className="font-mono text-[11px] text-faint">{relLabel(r.minutesAgo)}</span>,
          },
          {
            key: "severity",
            label: "Severity",
            render: (r: (typeof rows)[number]) => <Badge tone={severityTone[r.severity]}>{r.severity}</Badge>,
          },
          ]}
        />
      </div>

      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-faint">
        chain head 0x9e4b…c21a · {rows.length} entries in view · integrity verified
      </p>
    </div>
  );
}
