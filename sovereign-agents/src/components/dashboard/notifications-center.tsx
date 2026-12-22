"use client";

import { useMemo, useState } from "react";
import { BellOff, CheckCheck, Coins, Gem, Handshake, Info, Rocket, Scale, Sparkles } from "lucide-react";
import { useApi } from "@/components/dashboard/data";
import { EmptyState, PageHeader, Panel } from "@/components/ui/panel";
import { SkeletonRows } from "@/components/ui/skeleton";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { TimeAgo } from "@/components/ui/time";
import { cn } from "@/lib/utils";
import type { AppNotification } from "@/lib/types";

/* ── notifications center ─────────────────────────────────
   Streams GET /api/notifications, filters by kind and marks
   everything read through POST /api/notifications/read. */

type KindFilter = "all" | AppNotification["kind"];

const KIND_FILTERS: { id: KindFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "sale", label: "Sales" },
  { id: "offer", label: "Offers" },
  { id: "deploy", label: "Deploys" },
  { id: "system", label: "System" },
  { id: "license", label: "Licenses" },
  { id: "mint", label: "Mints" },
];

const KIND_META: Record<AppNotification["kind"], { icon: typeof Info; wrap: string }> = {
  sale: { icon: Coins, wrap: "border-accent/30 bg-accent/10 text-accent" },
  offer: { icon: Handshake, wrap: "border-gold/30 bg-gold/10 text-gold" },
  deploy: { icon: Rocket, wrap: "border-violet/30 bg-violet/10 text-violet" },
  system: { icon: Info, wrap: "border-cyanx/30 bg-cyanx/10 text-cyanx" },
  license: { icon: Scale, wrap: "border-magenta/30 bg-magenta/10 text-magenta" },
  mint: { icon: Gem, wrap: "border-cyanx/30 bg-cyanx/10 text-cyanx" },
};

export function NotificationsCenter() {
  const { toast } = useToast();
  const { data, loading, refetch } = useApi<{ notifications: AppNotification[] }>("/api/notifications");
  const [filter, setFilter] = useState<KindFilter>("all");
  const [marking, setMarking] = useState(false);

  const items = useMemo(() => data?.notifications ?? [], [data]);
  const unread = items.filter((n) => !n.read).length;

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of items) map.set(n.kind, (map.get(n.kind) ?? 0) + 1);
    return map;
  }, [items]);

  const filtered = filter === "all" ? items : items.filter((n) => n.kind === filter);

  const markAllRead = async () => {
    if (marking || unread === 0) return;
    setMarking(true);
    try {
      const res = await fetch("/api/notifications/read", { method: "POST" });
      if (!res.ok) {
        const problem = (await res.json().catch(() => ({}))) as { title?: string };
        throw new Error(problem.title ?? "The notification service did not respond.");
      }
      refetch();
      toast({ kind: "success", title: "All caught up", body: "Every notification is now marked as read." });
    } catch (e) {
      toast({ kind: "error", title: "Could not mark read", body: e instanceof Error ? e.message : "Try again in a moment." });
    } finally {
      setMarking(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Signals"
        title="Notifications"
        description="Sales, offers, deployments, licenses, mints and system messages for your portfolio — in one stream."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={unread > 0 ? "accent" : "neutral"} dot={unread > 0}>
              {unread > 0 ? `${unread} unread` : "all read"}
            </Badge>
            <Button
              variant="secondary"
              icon={marking ? undefined : <CheckCheck className="size-4" />}
              onClick={() => void markAllRead()}
              disabled={marking || unread === 0}
            >
              {marking ? "Marking…" : "Mark all read"}
            </Button>
          </div>
        }
      />

      {/* kind filters */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter notifications by kind">
        {KIND_FILTERS.map((f) => (
          <Chip key={f.id} active={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
            <span className="ml-1.5 font-mono text-[10px] text-faint">
              {f.id === "all" ? items.length : (counts.get(f.id) ?? 0)}
            </span>
          </Chip>
        ))}
      </div>

      {/* stream */}
      {loading && !data ? (
        <Panel className="p-4">
          <SkeletonRows count={6} />
        </Panel>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BellOff className="size-8" />}
          title={items.length === 0 ? "No notifications yet" : "Nothing in this category"}
          description={
            items.length === 0
              ? "Sales, offers, deployments and platform messages will land here as they happen."
              : "Try a different kind — or mark everything read and enjoy the quiet."
          }
          action={
            items.length === 0 ? (
              <Button href="/dashboard" variant="outline" size="sm" icon={<Sparkles className="size-3.5" />}>
                Back to overview
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Panel>
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <MicroLabel className="text-accent">notification stream</MicroLabel>
            <span className="font-mono text-xs text-faint">
              {filtered.length} of {items.length} shown
            </span>
          </div>
          <ul role="list" aria-label="Notifications" className="divide-y divide-line/60">
            {filtered.map((n) => {
              const meta = KIND_META[n.kind];
              const Icon = meta.icon;
              return (
                <li key={n.id} className={cn("flex items-start gap-4 px-5 py-4", !n.read && "bg-accent/[0.04]")}>
                  <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border", meta.wrap)} aria-hidden="true">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-ink">{n.title}</span>
                      {!n.read && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-accent">
                          <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
                          unread
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{n.body}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <TimeAgo at={n.at} className="font-mono text-[10px] text-faint" />
                    <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-faint">{n.kind}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}
