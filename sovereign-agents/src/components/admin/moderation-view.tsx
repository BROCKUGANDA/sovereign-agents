"use client";

import { useCallback, useMemo, useState } from "react";
import { CheckCircle2, Flag, Inbox, ShieldCheck, XCircle } from "lucide-react";
import type { ModerationItem } from "@/lib/types";
import { useToast } from "@/components/ui/toast";
import { PageHeader, Panel, SectionHeading } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs } from "@/components/ui/tabs";
import { SkeletonRows } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { TimeAgo } from "@/components/ui/time";
import { cn } from "@/lib/utils";

/* ── trust & safety queue — real data via /api/moderation ── */

type Status = ModerationItem["status"];

const kindTone: Record<ModerationItem["kind"], "cyan" | "violet" | "magenta"> = {
  agent: "cyan",
  listing: "violet",
  review: "magenta",
};

const statusTone: Record<Status, "gold" | "accent" | "danger"> = {
  pending: "gold",
  approved: "accent",
  rejected: "danger",
};

const EMPTY_COPY: Record<Status, { title: string; body: string }> = {
  pending: {
    title: "Queue is clear",
    body: "No pending reports. New reports from the platform watchers and community moderators land here for review.",
  },
  approved: {
    title: "Nothing approved yet",
    body: "Reports you approve — actioned and kept for the audit trail — will be listed in this tab.",
  },
  rejected: {
    title: "Nothing rejected yet",
    body: "Reports dismissed as not actionable will be archived in this tab with their resolution time.",
  },
};

export function ModerationView({ initial }: { initial: ModerationItem[] }) {
  const { toast } = useToast();
  const [items, setItems] = useState<ModerationItem[]>(initial);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const refetch = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/moderation");
      if (res.ok) {
        const data: { items: ModerationItem[] } = await res.json();
        setItems(data.items);
      }
    } catch {
      /* keep current snapshot — transient network issue */
    }
    setSyncing(false);
  }, []);

  const counts = useMemo(
    () => ({
      pending: items.filter((m) => m.status === "pending").length,
      approved: items.filter((m) => m.status === "approved").length,
      rejected: items.filter((m) => m.status === "rejected").length,
    }),
    [items]
  );

  const resolve = useCallback(
    async (item: ModerationItem, action: "approved" | "rejected") => {
      if (busyId) return;
      setBusyId(item.id);
      /* optimistic — flip status immediately, revert on failure */
      setItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, status: action } : m)));
      try {
        const res = await fetch("/api/moderation", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, action }),
        });
        if (!res.ok) {
          const p = (await res.json().catch(() => ({}))) as { title?: string };
          toast({ kind: "error", title: p.title ?? "Moderation action failed", body: `${item.refLabel} was not resolved — state restored.` });
          setItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, status: "pending" } : m)));
          setBusyId(null);
          return;
        }
        toast({
          kind: action === "approved" ? "success" : "info",
          title: action === "approved" ? "Report approved" : "Report rejected",
          body: `${item.refLabel} — ${item.reason.toLowerCase()} · case ${item.id} resolved and logged to the audit trail.`,
        });
        await refetch();
      } catch {
        toast({ kind: "error", title: "Network error", body: "Could not reach the moderation service — state restored." });
        setItems((prev) => prev.map((m) => (m.id === item.id ? { ...m, status: "pending" } : m)));
      }
      setBusyId(null);
    },
    [busyId, refetch, toast]
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Trust & safety"
        title="Moderation"
        description="Reports filed against agents, listings and reviews — approve to action the report, reject to dismiss it. Every decision is hash-chained into the audit log."
        actions={
          <Button variant="secondary" size="sm" onClick={() => void refetch()} disabled={syncing} icon={<Inbox className="size-3.5" />}>
            {syncing ? "Syncing…" : "Refresh queue"}
          </Button>
        }
      />

      <Tabs
        label="Moderation queue by status"
        initial={0}
        tabs={[
          { id: "pending", label: "Pending", count: counts.pending },
          { id: "approved", label: "Approved", count: counts.approved },
          { id: "rejected", label: "Rejected", count: counts.rejected },
        ]}
      >
        {(active) => {
          const list = items.filter((m) => m.status === active);
          if (list.length === 0) {
            return (
              <EmptyState
                icon={<ShieldCheck className="size-6" />}
                title={EMPTY_COPY[active as Status].title}
                body={EMPTY_COPY[active as Status].body}
              />
            );
          }
          return (
            <ul className="space-y-4" aria-label={`${active} moderation reports`}>
              {list.map((m) => (
                <li key={m.id}>
                  <Panel className="p-5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Badge tone={kindTone[m.kind]}>{m.kind}</Badge>
                      <span className="text-sm font-semibold text-ink">{m.refLabel}</span>
                      <span className="font-mono text-[10px] text-faint">{m.refId}</span>
                      <Badge tone={statusTone[m.status]} dot={m.status === "pending"} className="ml-auto">
                        {m.status}
                      </Badge>
                    </div>

                    <p className="mt-3 text-sm font-medium text-accent">{m.reason}</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">{m.detail}</p>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line/60 pt-3.5">
                      <div className="flex items-center gap-2 font-mono text-[10px] text-faint">
                        <Flag className="size-3" />
                        <span>reported by</span>
                        <span className="text-muted">{m.reporter}</span>
                        <span aria-hidden="true">·</span>
                        <TimeAgo at={m.reportedAt} />
                      </div>

                      {m.status === "pending" ? (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            icon={<CheckCircle2 className="size-3.5" />}
                            disabled={busyId === m.id}
                            onClick={() => void resolve(m, "approved")}
                            aria-label={`Approve report against ${m.refLabel}`}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            icon={<XCircle className="size-3.5" />}
                            disabled={busyId === m.id}
                            onClick={() => void resolve(m, "rejected")}
                            aria-label={`Reject report against ${m.refLabel}`}
                          >
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <span className={cn("font-mono text-[10px] uppercase tracking-[0.14em]", m.status === "approved" ? "text-accent" : "text-danger")}>
                          resolved · {m.status}
                        </span>
                      )}
                    </div>
                  </Panel>
                </li>
              ))}
            </ul>
          );
        }}
      </Tabs>

      {syncing && (
        <div aria-busy="true" aria-label="Refreshing moderation queue">
          <SkeletonRows count={2} />
        </div>
      )}

      <SectionHeading
        eyebrow="Policy"
        title="How resolutions are applied"
        description="Approving a report actions it — the referenced content is flagged to the supervision consoles and the reporter is notified. Rejecting dismisses the report as not actionable. Both outcomes persist to the append-only audit log."
        className="max-w-2xl"
      />
    </div>
  );
}
