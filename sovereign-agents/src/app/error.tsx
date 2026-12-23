"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // production-grade observability hook point (Sentry/GA would attach here)
    console.error("[sovereign-agents]", error.digest ?? error.message);
  }, [error]);

  return (
    <ErrorState
      eyebrow="runtime fault"
      title="A node went dark"
      description="Something failed while rendering this view. The rest of the constellation is unaffected — retry, or navigate away and come back."
      digest={error.digest}
      onRetry={reset}
      homeHref="/"
      homeLabel="Return home"
    />
  );
}
