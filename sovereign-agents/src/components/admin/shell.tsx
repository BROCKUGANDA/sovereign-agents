"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Blocks, Dna, KeyRound, LayoutDashboard, Plug, ScrollText, Server, Shield, ShieldCheck, Store, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { ConnectModal } from "@/components/wallet/connect-modal";
import { useWallet } from "@/stores/wallet";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/moderation", label: "Moderation", icon: Shield, badge: true },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/marketplace", label: "Marketplace", icon: Store },
  { href: "/admin/contracts", label: "Contracts", icon: Blocks },
  { href: "/admin/genesis", label: "Genesis", icon: Dna },
  { href: "/admin/integrations", label: "Integrations", icon: Plug },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText },
  { href: "/admin/operations", label: "Operations", icon: Server },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const address = useWallet((s) => s.address);
  const isActive = (href: string) =>
    href === "/admin" ? pathname === href : pathname === href || pathname?.startsWith(href + "/");

  /* admin check + pending moderation count — fetched client-side */
  const [adminState, setAdminState] = useState<"loading" | "admin" | "denied">("loading");
  const [pendingCount, setPendingCount] = useState<number | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/platform/config")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
      .then((d: { isAdmin?: boolean }) => {
        if (cancelled) return;
        const isAdmin = d.isAdmin === true;
        setAdminState(isAdmin ? "admin" : "denied");
        if (!isAdmin) return;
        return fetch("/api/moderation?status=pending")
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
          .then((m: { items?: unknown[] }) => {
            if (!cancelled) setPendingCount(Array.isArray(m.items) ? m.items.length : 0);
          });
      })
      .catch(() => {
        if (!cancelled) setAdminState("denied");
      });
    return () => {
      cancelled = true;
    };
  }, [address]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-[70] border-b border-line bg-void/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-6">
          <Link href="/admin" className="flex items-center gap-3">
            <ShieldCheck className="size-5 text-gold" />
            <span className="flex flex-col leading-none">
              <span className="font-display text-[15px] font-bold tracking-[0.06em] text-ink">
                SOVEREIGN<span className="text-faint"> / </span><span className="text-gold">ADMIN</span>
              </span>
              <span className="micro mt-1 !text-[8px]">enterprise operations console</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <Badge tone="gold" dot>admin</Badge>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-raised/40 px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent/40 hover:text-ink"
            >
              <ArrowLeft className="size-3.5" />
              Back to platform
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-6 pb-24 pt-6">
        {adminState === "loading" ? (
          <div className="flex min-h-[50vh] items-center justify-center" aria-busy="true">
            <span className="micro animate-pulse text-faint">verifying administrator session…</span>
          </div>
        ) : adminState === "denied" ? (
          <div className="mx-auto max-w-xl py-16">
            <Panel className="flex flex-col items-center gap-5 p-8 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl border border-gold/30 bg-gold/10 text-gold">
                <KeyRound className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="font-display text-xl font-semibold tracking-tight text-ink">Administrator wallet required</h1>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  The admin console is restricted to the platform administrator wallet.
                  {address ? (
                    <> The connected wallet <span className="font-mono text-ink">{address.slice(0, 10)}…</span> does not hold the admin role.</>
                  ) : (
                    <> Connect the administrator wallet to continue.</>
                  )}
                </p>
              </div>
              {address ? (
                <Button variant="secondary" href="/">
                  Back to platform
                </Button>
              ) : (
                <Button variant="primary" onClick={() => setConnectOpen(true)}>
                  Connect wallet
                </Button>
              )}
            </Panel>
          </div>
        ) : (
        <div className="grid gap-8 lg:grid-cols-[240px_1fr]">
          <aside>
            {/* desktop rail */}
            <nav className="sticky top-24 hidden space-y-1 lg:block" aria-label="Admin sections">
              <div className="micro mb-4 px-3">Operations</div>
              {NAV.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                const showBadge = item.badge && pendingCount !== null && pendingCount > 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg border px-3 py-2 text-[13px] font-medium transition-all duration-200",
                      active
                        ? "border-gold/35 bg-gold/10 text-ink"
                        : "border-transparent text-muted hover:border-line hover:bg-raised/50 hover:text-ink"
                    )}
                  >
                    <Icon className={cn("size-4", active ? "text-gold" : "text-faint")} />
                    {item.label}
                    {showBadge && (
                      <span
                        aria-label={`${pendingCount} pending moderation reports`}
                        className="ml-auto rounded-full border border-gold/40 bg-gold/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-gold"
                      >
                        {pendingCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* mobile chip row */}
            <nav className="hide-scrollbar -mx-6 flex gap-2 overflow-x-auto px-6 pb-2 lg:hidden" aria-label="Admin sections">
              {NAV.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                const showBadge = item.badge && pendingCount !== null && pendingCount > 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors",
                      active ? "border-gold/50 bg-gold/15 text-gold" : "border-line bg-raised/50 text-muted"
                    )}
                  >
                    <Icon className="size-3.5" />
                    {item.label}
                    {showBadge && (
                      <span
                        aria-label={`${pendingCount} pending moderation reports`}
                        className="rounded-full border border-gold/40 bg-gold/10 px-1.5 font-mono text-[10px] font-medium text-gold"
                      >
                        {pendingCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </aside>

          <div className="min-w-0">{children}</div>
        </div>
        )}
      </div>
      <ConnectModal open={connectOpen} onClose={() => setConnectOpen(false)} />
    </div>
  );
}
