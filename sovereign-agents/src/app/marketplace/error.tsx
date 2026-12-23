"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

export default function MarketplaceError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[sovereign-agents][marketplace]", error.digest ?? error.message);
  }, [error]);

  return (
    <ErrorState
      eyebrow="exchange segment fault"
      title="The exchange feed went dark"
      description="Live listings, auctions or performance summaries could not be loaded. On-chain ownership and active orders are safe — retry or browse all agents."
      digest={error.digest}
      onRetry={reset}
      homeHref="/marketplace"
      homeLabel="Sovereign Exchange"
      secondaryHref="/explore"
      secondaryLabel="Explore agents"
    />
  );
}
