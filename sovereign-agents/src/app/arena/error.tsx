"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function ArenaError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[sovereign-agents][arena]", error.digest ?? error.message);
  }, [error]);

  return (
    <ErrorState
      eyebrow="arena segment fault"
      title="The Colosseum dimmed briefly"
      description="World data, leaderboards or the verified runtime console could not be rendered. Existing matches and credentials are safe — retry or return to the Arena hub."
      digest={error.digest}
      onRetry={reset}
      homeHref="/arena"
      homeLabel="Arena hub"
      secondaryHref="/genesis"
      secondaryLabel="Genesis overview"
    />
  );
}
