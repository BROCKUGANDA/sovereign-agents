"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Bell, Bot, Bookmark, Coins, Heart, Layers, LayoutDashboard, Scale, Settings } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/agents", label: "Agents", icon: Bot },
  { href: "/dashboard/collections", label: "Collections", icon: Layers },
  { href: "/dashboard/favorites", label: "Favorites", icon: Heart },
  { href: "/dashboard/watchlist", label: "Watchlist", icon: Bookmark },
  { href: "/dashboard/activity", label: "Activity", icon: Activity },
  { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
  { href: "/dashboard/earnings", label: "Earnings", icon: Coins },
  { href: "/dashboard/licenses", label: "Licenses", icon: Scale },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export function DashboardSidebar() {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/dashboard" ? pathname === href : pathname === href || pathname?.startsWith(href + "/");

  return (
    <>
      {/* desktop rail */}
      <aside className="hidden lg:block">
        <nav className="sticky top-28 space-y-1" aria-label="Dashboard sections">
          <div className="micro mb-4 px-3">Creator console</div>
          {NAV.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-[13.5px] font-medium transition-all duration-200",
                  active
                    ? "border-accent/35 bg-accent/10 text-ink shadow-[0_0_20px_-8px_rgba(46,230,168,0.5)]"
                    : "border-transparent text-muted hover:border-line hover:bg-raised/50 hover:text-ink"
                )}
              >
                <Icon className={cn("size-4", active ? "text-accent" : "text-faint")} />
                {item.label}
              </Link>
            );
          })}
          <div className="mt-6 rounded-xl border border-line bg-obsidian/50 p-4">
            <div className="micro">Operator status</div>
            <div className="mt-2 flex items-center gap-2 text-xs text-muted">
              <span className="size-1.5 rounded-full bg-accent animate-pulse-glow" />
              Runtime link nominal
            </div>
            <Link href="/create" className="mt-3 block text-xs font-medium text-cyanx hover:underline">
              Forge a new agent →
            </Link>
          </div>
        </nav>
      </aside>

      {/* mobile chip rail — horizontally scrollable, 44px touch targets */}
      <nav
        className="hide-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6 pb-2 lg:hidden"
        aria-label="Dashboard sections"
      >
        {NAV.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "touch-target flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2.5 text-xs font-medium transition-colors",
                active ? "border-accent/50 bg-accent/15 text-accent" : "border-line bg-raised/50 text-muted"
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
