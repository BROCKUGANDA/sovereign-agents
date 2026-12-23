"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function GenesisError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[sovereign-agents][genesis]", error.digest ?? error.message);
  }, [error]);

  return (
    <ErrorState
      eyebrow="genesis segment fault"
      title="The constellation lost a genesis signal"
      description="Tier policies, supply records or manifestation history could not be rendered. Your minted identities are unaffected — retry the view or return to the genesis overview."
      digest={error.digest}
      onRetry={reset}
      homeHref="/genesis"
      homeLabel="Genesis overview"
      secondaryHref="/"
      secondaryLabel="Return to constellation"
    />
  );
}
