"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // production-grade observability hook point (Sentry/GA would attach here)
    console.error("[sovereign-agents]", error.digest ?? error.message);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-xl flex-col items-center justify-center px-6 pt-24 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl border border-danger/40 bg-danger/10 text-danger">
        <AlertTriangle className="size-6" aria-hidden="true" />
      </span>
      <p className="micro mt-6 text-danger">runtime fault</p>
      <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-ink">
        A node went <span className="text-danger">dark</span>
      </h1>
      <p className="mt-4 text-[15px] leading-relaxed text-muted">
        Something failed while rendering this view. The rest of the constellation is unaffected —
        retry, or navigate away and come back.
      </p>
      {error.digest && (
        <p className="mt-3 font-mono text-[10px] tracking-wider text-faint">
          TRACE {error.digest}
        </p>
      )}
      <div className="mt-8 flex items-center gap-3">
        <button
          onClick={reset}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-accent/40 bg-accent/10 px-5 text-sm font-semibold text-accent transition-colors hover:bg-accent/20"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Try again
        </button>
        <Link
          href="/"
          className="inline-flex h-11 items-center rounded-xl border border-line bg-raised/50 px-5 text-sm font-medium text-muted transition-colors hover:text-ink"
        >
          Return home
        </Link>
      </div>
    </div>
  );
}
