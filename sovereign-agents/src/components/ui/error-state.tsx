import type { ReactNode } from "react";
import { AlertTriangle, ArrowLeft, Home, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * THE LIVING CONSTELLATION error states.
 * A "dark node" orbital illustration, technical micro-labels and recovery
 * actions used by route error boundaries and client data views.
 */

export interface ErrorStateProps {
  eyebrow?: string;
  title?: string;
  description?: string;
  digest?: string;
  onRetry?: () => void;
  retryLabel?: string;
  homeHref?: string;
  homeLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  compact?: boolean;
  className?: string;
  children?: ReactNode;
}

export function ErrorState({
  eyebrow = "segment fault",
  title = "A node went dark",
  description = "Something failed while rendering this view. The rest of the constellation is unaffected — retry, or navigate away and come back.",
  digest,
  onRetry,
  retryLabel = "Try again",
  homeHref = "/",
  homeLabel = "Return home",
  secondaryHref,
  secondaryLabel,
  compact = false,
  className,
  children,
}: ErrorStateProps) {
  if (compact) {
    return (
      <section role="alert" aria-live="assertive" data-error-state="compact" className={cn("relative overflow-hidden rounded-2xl border border-danger/30 bg-obsidian/70 p-5", className)}>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-danger/50 to-transparent" aria-hidden="true" />
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-danger/40 bg-danger/10 text-danger">
            <AlertTriangle className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="micro text-danger">{eyebrow}</div>
            <h3 className="mt-1 font-display text-base font-semibold text-ink">{title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">{description}</p>
            {digest && <p className="mt-2 font-mono text-[10px] tracking-wider text-faint">TRACE {digest}</p>}
            {onRetry && (
              <button type="button" onClick={onRetry} className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-3 text-xs font-semibold text-accent transition-colors hover:bg-accent/20">
                <RotateCcw className="size-3.5" aria-hidden="true" />
                {retryLabel}
              </button>
            )}
          </div>
        </div>
        {children}
      </section>
    );
  }

  return (
    <section role="alert" aria-live="assertive" data-error-state="segment" className={cn("mx-auto flex min-h-[72vh] max-w-2xl flex-col items-center justify-center px-6 pb-24 pt-28 text-center md:pt-32", className)}>
      <div className="relative mb-7">
        <div className="pointer-events-none absolute inset-0 -z-10 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-danger)_22%,transparent),transparent_70%)] blur-2xl" aria-hidden="true" />
        <div className="relative size-24" aria-hidden="true">
          <div className="absolute inset-0 rounded-full border border-danger/25" />
          <div className="absolute inset-[12%] rounded-full border border-dashed border-gold/30 animate-spin motion-reduce:animate-none" style={{ animationDuration: "26s" }} />
          <div className="absolute inset-0 animate-spin motion-reduce:animate-none" style={{ animationDuration: "18s", animationDirection: "reverse" }}>
            <span className="absolute left-1/2 top-0 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold shadow-[0_0_10px_var(--color-gold)]" />
            <span className="absolute bottom-0 left-1/2 size-1 -translate-x-1/2 translate-y-1/2 rounded-full bg-danger/80" />
          </div>
          <div className="absolute inset-[28%] flex items-center justify-center rounded-full border border-danger/40 bg-danger/10 text-danger shadow-[0_0_36px_-10px_var(--color-danger)]">
            <AlertTriangle className="size-6" aria-hidden="true" />
          </div>
        </div>
      </div>
      <div className="micro text-danger">{eyebrow}</div>
      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-ink md:text-5xl">{title}</h1>
      <p className="mx-auto mt-4 max-w-lg text-[15px] leading-relaxed text-muted">{description}</p>
      {digest && (
        <p className="mt-4 rounded-full border border-line bg-obsidian/60 px-3 py-1 font-mono text-[10px] tracking-wider text-faint">
          TRACE {digest}
        </p>
      )}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-5 text-sm font-semibold text-accent transition-colors hover:bg-accent/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            {retryLabel}
          </button>
        )}
        {homeHref && (
          <a
            href={homeHref}
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-raised/50 px-5 text-sm font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <Home className="size-4" aria-hidden="true" />
            {homeLabel}
          </a>
        )}
        {secondaryHref && secondaryLabel && (
          <a href={secondaryHref} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm text-muted transition-colors hover:text-accent">
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            {secondaryLabel}
          </a>
        )}
      </div>
      {children}
    </section>
  );
}

/** Inline data-fetch failure box for client consoles that keep their frame. */
export function InlineErrorState({
  title = "Could not reach the constellation",
  detail,
  onRetry,
  retryLabel = "Retry",
  className,
}: {
  title?: string;
  detail?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}) {
  return (
    <div role="alert" data-error-state="inline" className={cn("relative overflow-hidden rounded-2xl border border-danger/30 bg-danger/[0.04] px-4 py-4 sm:px-5", className)}>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-gradient-to-b from-danger/70 via-gold/60 to-transparent" aria-hidden="true" />
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-danger/40 bg-danger/10 text-danger">
          <AlertTriangle className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="micro text-danger">link interrupted</div>
          <div className="mt-0.5 font-display text-sm font-semibold text-ink">{title}</div>
          {detail && <div className="mt-0.5 break-words text-xs text-muted">{detail}</div>}
        </div>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/10 px-3 text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            {retryLabel}
          </button>
        )}
      </div>
    </div>
  );
}
