"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";

/** Last-resort boundary for failures in the root layout itself. */
export default function RootGlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[sovereign-agents][root]", error.digest ?? error.message);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#030409", color: "#e9edfb", fontFamily: "system-ui, sans-serif" }}>
        <ErrorState
          eyebrow="root boundary fault"
          title="The constellation lost its anchor"
          description="The application shell failed to render. Retry to rebuild the view; your identities and records are unaffected."
          digest={error.digest}
          onRetry={reset}
          homeHref="/"
          homeLabel="Reload home"
        />
      </body>
    </html>
  );
}
