"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function AdminGenesisError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[sovereign-agents][admin-genesis]", error.digest ?? error.message);
  }, [error]);

  return (
    <ErrorState
      eyebrow="genesis control fault"
      title="The control center lost telemetry"
      description="Collections, templates or the mint lifecycle monitor could not be loaded. No policy or contract state was changed — retry or return to the admin overview."
      digest={error.digest}
      onRetry={reset}
      homeHref="/admin"
      homeLabel="Admin overview"
      secondaryHref="/admin/contracts"
      secondaryLabel="Contracts"
    />
  );
}
