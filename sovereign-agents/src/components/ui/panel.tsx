import type { ReactNode, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export function Panel({
  children,
  className,
  glow,
  hover,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { glow?: boolean; hover?: boolean }) {
  return (
    <div
      className={cn(
        "relative rounded-2xl border border-line bg-gradient-to-b from-raised/50 to-obsidian/80 backdrop-blur-sm",
        glow && "shadow-[0_0_60px_-24px_rgba(46,230,168,0.35)]",
        hover && "panel-hover",
        className
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  align?: "left" | "center";
  className?: string;
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <div className="micro mb-3 text-accent">{eyebrow}</div>}
      <h2 className="font-display text-3xl font-semibold tracking-tight text-ink md:text-4xl">{title}</h2>
      {description && <p className="mt-4 text-[15px] leading-relaxed text-muted">{description}</p>}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-5 md:flex-row md:items-end md:justify-between", className)}>
      <div className="max-w-2xl">
        {eyebrow && <div className="micro mb-3 text-accent">{eyebrow}</div>}
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink md:text-[40px] md:leading-[1.1]">{title}</h1>
        {description && <p className="mt-3 text-[15px] leading-relaxed text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

export function Stat({
  label,
  value,
  delta,
  sub,
  className,
}: {
  label: string;
  value: ReactNode;
  delta?: string;
  sub?: string;
  className?: string;
}) {
  return (
    <div className={cn("panel p-5", className)}>
      <div className="micro">{label}</div>
      <div className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink">{value}</div>
      {(delta || sub) && (
        <div className="mt-1.5 flex items-center gap-2 text-xs">
          {delta && <span className={delta.startsWith("-") ? "text-danger" : "text-accent"}>{delta}</span>}
          {sub && <span className="text-faint">{sub}</span>}
        </div>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-raised/70", className)} />;
}

export function EmptyState({
  title,
  description,
  action,
  icon,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-obsidian/40 px-6 py-16 text-center", className)}>
      {icon && <div className="mb-4 text-faint">{icon}</div>}
      <div className="font-display text-lg font-semibold text-ink">{title}</div>
      {description && <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
