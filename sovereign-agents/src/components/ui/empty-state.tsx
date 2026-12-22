import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Friendly empty state with optional action (WCAG: heading + descriptive text) */
export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-raised/20 px-6 py-14 text-center", className)}>
      {icon && <div className="mb-4 flex size-12 items-center justify-center rounded-2xl border border-line bg-raised/50 text-muted">{icon}</div>}
      <h3 className="font-display text-base font-semibold tracking-tight text-ink">{title}</h3>
      {body && <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
