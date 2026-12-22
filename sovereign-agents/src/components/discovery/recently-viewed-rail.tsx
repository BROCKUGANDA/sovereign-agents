"use client";

import Link from "next/link";
import { Bot, History, Layers, Tag, User } from "lucide-react";
import type { ComponentType } from "react";
import { usePrefs, type RecentItem } from "@/stores/prefs";
import { TimeAgo } from "@/components/ui/time";

/* ── recently viewed rail ────────────────────────────────
   Horizontal snap-rail of the last entities (agents,
   collections, creators, listings) opened on this device.
   Sourced from the persisted usePrefs() store — renders
   nothing until the store has rehydrated with history. */

const TYPE_META: Record<RecentItem["type"], { icon: ComponentType<{ className?: string }>; label: string }> = {
  agent: { icon: Bot, label: "agent" },
  collection: { icon: Layers, label: "collection" },
  creator: { icon: User, label: "creator" },
  listing: { icon: Tag, label: "listing" },
};

export function RecentlyViewedRail() {
  const recentlyViewed = usePrefs((s) => s.recentlyViewed);

  /* hidden entirely while empty — the section appears once there is history */
  if (recentlyViewed.length === 0) return null;

  return (
    <section className="mt-6" aria-label="Recently viewed">
      <div className="mb-3 flex items-center gap-2">
        <History className="size-3.5 text-faint" aria-hidden />
        <span className="micro text-faint">recently viewed · this device</span>
      </div>
      <div className="snap-rail">
        {recentlyViewed.map((item) => {
          const meta = TYPE_META[item.type] ?? TYPE_META.agent;
          const Icon = meta.icon;
          return (
            <Link
              key={`${item.type}-${item.id}`}
              href={item.href}
              className="panel panel-hover group flex w-60 items-center gap-3 p-3"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-line bg-obsidian/60 text-faint transition-colors group-hover:border-accent/40 group-hover:text-accent">
                <Icon className="size-4.5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink transition-colors group-hover:text-accent">
                  {item.name}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-faint">
                  {meta.label} · viewed <TimeAgo at={item.at} />
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
