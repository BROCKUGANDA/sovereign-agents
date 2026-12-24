"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Repeat, Sparkles, Wand2, LayoutDashboard } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Mobile bottom tab bar — thumb-reachable primary navigation
 * (safe-area aware, 44px+ targets, aria-current for the active route).
 */
const TABS = [
  { href: "/explore", label: "Explore", icon: Compass, match: ["/explore", "/agents", "/collections", "/creators"] },
  { href: "/marketplace", label: "Exchange", icon: Repeat, match: ["/marketplace"] },
  { href: "/create", label: "Forge", icon: Sparkles, match: ["/create"] },
  { href: "/studio", label: "Studio", icon: Wand2, match: ["/studio"] },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, match: ["/dashboard"] },
];

export function MobileTabBar() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/create")) return null;

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-[80] border-t border-line bg-obsidian/90 backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-stretch justify-around px-2 pb-[env(safe-area-inset-bottom,0px)]">
        {TABS.map((tab) => {
          const active = tab.match.some((m) => pathname === m || pathname?.startsWith(m + "/"));
          return (
            <li key={tab.href} className="flex-1">
              <Link
                href={tab.href}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 transition-colors",
                  active ? "text-accent" : "text-faint hover:text-muted"
                )}
              >
                <span className={cn("relative flex size-7 items-center justify-center", active && "drop-shadow-[0_0_10px_rgba(46,230,168,0.6)]")}>
                  <tab.icon className="size-[22px]" aria-hidden="true" />
                  {active && <span className="absolute -top-1.5 h-1 w-1 rounded-full bg-accent" aria-hidden="true" />}
                </span>
                <span className="text-[10px] font-medium tracking-wide">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
