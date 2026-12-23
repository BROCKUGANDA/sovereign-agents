"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function RevealError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[sovereign-agents][genesis-reveal]", error.digest ?? error.message);
  }, [error]);

  return (
    <ErrorState
      eyebrow="presentation fault"
      title="The manifestation could not be staged"
      description="The genesis presentation could not load its verified record or visual profile. No transaction was attempted — retry or replay from the agent passport."
      digest={error.digest}
      onRetry={reset}
      homeHref="/genesis"
      homeLabel="Genesis overview"
      secondaryHref="/arena"
      secondaryLabel="Enter the Arena"
    />
  );
}
