"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/** Owner/admin action to re-run metadata verification for a confirmed mint stuck in RECOVERING. */
export function PassportRecovery({ agentId, action = "recover", label = "Re-run metadata verification" }: { agentId: string; action?: "recover" | "acknowledge"; label?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/genesis/agents/${encodeURIComponent(agentId)}/presentation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
      if (!res.ok) throw new Error(json.detail ?? json.title ?? `Request failed (${res.status})`);
      toast({ kind: "success", title: action === "recover" ? "Metadata verified" : "Presentation acknowledged", body: "The genesis record was updated. No new transaction was sent." });
      router.refresh();
    } catch (e) {
      toast({ kind: "error", title: "Action failed", body: e instanceof Error ? e.message : "Try again" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button size="sm" variant="primary" onClick={run} disabled={busy}>
      {busy ? "Working…" : label}
    </Button>
  );
}
