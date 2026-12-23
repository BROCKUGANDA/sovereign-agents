"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function ForgeReviewError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[sovereign-agents][forge-review]", error.digest ?? error.message);
  }, [error]);

  return (
    <ErrorState
      eyebrow="forge fault"
      title="The forge chamber lost focus"
      description="The review step could not be rendered. No mint transaction was prepared or sent — your local draft is still on this device. Retry or restart the identity step."
      digest={error.digest}
      onRetry={reset}
      homeHref="/create/identity"
      homeLabel="Identity step"
      secondaryHref="/create"
      secondaryLabel="Forge overview"
    />
  );
}
