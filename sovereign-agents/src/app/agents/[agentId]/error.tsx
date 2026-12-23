"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function AgentDetailError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[sovereign-agents][agent]", error.digest ?? error.message);
  }, [error]);

  return (
    <ErrorState
      eyebrow="agent segment fault"
      title="This agent could not be projected"
      description="The agent profile failed to render. Ownership, metadata and credentials remain intact — retry or return to discovery."
      digest={error.digest}
      onRetry={reset}
      homeHref="/explore"
      homeLabel="Explore agents"
      secondaryHref="/arena"
      secondaryLabel="Arena hub"
    />
  );
}
