"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function PassportError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[sovereign-agents][passport]", error.digest ?? error.message);
  }, [error]);

  return (
    <ErrorState
      eyebrow="passport segment fault"
      title="The passport could not be assembled"
      description="Genesis origin, verified credentials or ownership history could not be read for this agent. The sealed record is unaffected — retry the view or return to the agent profile."
      digest={error.digest}
      onRetry={reset}
      homeHref="/explore"
      homeLabel="Explore agents"
      secondaryHref="/genesis"
      secondaryLabel="Genesis overview"
    />
  );
}
