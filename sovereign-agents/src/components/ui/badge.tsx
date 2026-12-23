import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Tone = "accent" | "cyan" | "violet" | "magenta" | "gold" | "danger" | "neutral" | "outline";

const tones: Record<Tone, string> = {
  accent: "bg-accent/12 text-accent border-accent/30",
  cyan: "bg-cyanx/12 text-cyanx border-cyanx/30",
  violet: "bg-violet/12 text-violet border-violet/30",
  magenta: "bg-magenta/12 text-magenta border-magenta/30",
  gold: "bg-gold/12 text-gold border-gold/30",
  danger: "bg-danger/12 text-danger border-danger/30",
  neutral: "bg-raised text-muted border-line",
  outline: "bg-transparent text-muted border-line",
};

export function Badge({
  tone = "neutral",
  children,
  className,
  dot,
  title,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
  dot?: boolean;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em]",
        tones[tone],
        className
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current animate-pulse-glow" />}
      {children}
    </span>
  );
}

export function MicroLabel({
  children,
  className,
  bright,
}: {
  children: ReactNode;
  className?: string;
  bright?: boolean;
}) {
  return <span className={cn("micro", bright && "micro-bright", className)}>{children}</span>;
}

export function StatusPill({ status, className }: { status: string; className?: string }) {
  const map: Record<string, Tone> = {
    live: "accent", active: "accent", online: "accent", confirmed: "accent", synced: "accent",
    pass: "accent", minted: "cyan", deployed: "violet", processing: "violet", deploying: "violet",
    validating: "cyan", queued: "neutral", idle: "gold", unbound: "neutral", draft: "neutral",
    pending: "gold", confirming: "gold", syncing: "gold", warn: "gold", drifted: "gold",
    paused: "gold", sold: "violet", accepted: "accent", expired: "neutral", retired: "neutral",
    cancelled: "neutral", declined: "neutral", offline: "neutral", error: "danger", fail: "danger",
    failed: "danger", revoked: "danger", mythic: "magenta", epic: "violet", rare: "cyan",
    standard: "neutral", connected: "accent", available: "cyan", coming: "neutral",
  };
  return (
    <Badge tone={map[status] ?? "neutral"} dot={["live", "active", "online", "error", "fail"].includes(status)} className={className}>
      {status}
    </Badge>
  );
}
