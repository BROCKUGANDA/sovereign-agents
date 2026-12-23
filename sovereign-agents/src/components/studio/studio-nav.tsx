"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Boxes, KeyRound, SlidersHorizontal, UserCog } from "lucide-react";
import { Badge, MicroLabel, StatusPill } from "@/components/ui/badge";
import { ChainBadge } from "@/components/ui/chain";
import type { Agent } from "@/lib/types";
import { cn } from "@/lib/utils";

const SUB_TABS = [
  { segment: "", label: "Workshop", icon: SlidersHorizontal },
  { segment: "assets", label: "Assets", icon: Boxes },
  { segment: "permissions", label: "Permissions", icon: UserCog },
  { segment: "runtime", label: "Runtime", icon: KeyRound },
] as const;

export function StudioNav({ agent }: { agent: Agent }) {
  return (
    <Suspense fallback={null}>
      <StudioNavInner agent={agent} />
    </Suspense>
  );
}

function StudioNavInner({ agent }: { agent: Agent }) {
  const pathname = usePathname();
  const base = `/studio/${agent.id}`;

  return (
    <div className="border-b border-line">
      <div className="mx-auto max-w-7xl px-6 pt-28 md:pt-32">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <Link href="/studio" className="micro transition-colors hover:text-accent">
                ← studio
              </Link>
              <span className="micro text-faint">/</span>
              <MicroLabel className="text-accent">agent workshop</MicroLabel>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <h1 className="font-display text-3xl font-semibold tracking-tight text-ink md:text-[38px]">
                {agent.name}
              </h1>
              {agent.tokenId && (
                <span className="rounded-md border border-line bg-raised/50 px-2 py-1 font-mono text-[11px] text-muted">
                  #{agent.tokenId}
                </span>
              )}
              <ChainBadge chainId={agent.chainId} />
              <StatusPill status={agent.status} />
            </div>
            <p className="mt-2 max-w-xl text-sm text-muted">{agent.tagline}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Badge tone="outline">v{agent.version}</Badge>
            <Link
              href={`/agents/${agent.id}`}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-accent/40 px-4 text-sm font-medium text-accent transition-colors hover:bg-accent/10 hover:border-accent/70"
            >
              View public page <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        </div>

        {/* sub navigation */}
        <nav className="mt-8 flex gap-1 overflow-x-auto hide-scrollbar" aria-label="Studio sections">
          {SUB_TABS.map((t) => {
            const href = t.segment ? `${base}/${t.segment}` : base;
            const active = pathname === href;
            return (
              <Link
                key={t.segment}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex items-center gap-2 whitespace-nowrap rounded-t-xl border border-b-0 px-5 py-3 text-[13px] font-medium transition-colors",
                  active
                    ? "border-line bg-panel text-ink"
                    : "border-transparent text-muted hover:text-ink"
                )}
              >
                <t.icon className={cn("size-4", active ? "text-accent" : "text-faint")} />
                {t.label}
                {active && <span className="absolute inset-x-4 bottom-0 h-px bg-accent" />}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
