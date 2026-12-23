"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, CheckCircle2, Loader2 } from "lucide-react";
import type { Address } from "viem";
import { Button } from "@/components/ui/button";
import { MicroLabel } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { useTx } from "@/components/providers";
import { useWallet } from "@/stores/wallet";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { mintIdentityWithVoucherOnChain, type MintVoucherInput } from "@/lib/chain/client-tx";

/**
 * Legacy V1 → V2 migration claim panel. Shown on the Passport when the active
 * chain is on the V2 suite but this agent still points at a legacy V1 token.
 * The owner prepares a server-signed migration voucher and submits it to V2.
 */
export function MigrationClaimPanel({
  agentId,
  agentName,
  owner,
  royaltyBps,
  claimStatus,
  legacyTokenId,
  newTokenId,
}: {
  agentId: string;
  agentName: string;
  owner: string;
  royaltyBps: number;
  claimStatus?: "pending" | "claimed" | "cancelled" | null;
  legacyTokenId?: string;
  newTokenId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { runTx } = useTx();
  const address = useWallet((s) => s.address);
  const [busy, setBusy] = useState(false);
  const isOwner = !!address && address.toLowerCase() === owner.toLowerCase();

  if (claimStatus === "claimed") {
    return (
      <div className="rounded-xl border border-accent/25 bg-accent/[0.04] p-4 text-xs text-muted" data-migration-claim="claimed">
        <div className="flex items-center gap-2 text-accent"><CheckCircle2 className="size-4" aria-hidden="true" /><span className="font-medium">Identity migrated to V2</span></div>
        <p className="mt-1.5">Legacy token #{legacyTokenId || "?"} → V2 token #{newTokenId || "?"}. The legacy token record is preserved in the append-only claim history.</p>
      </div>
    );
  }

  const claim = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/agents/${agentId}/migration-claim`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const json = (await res.json().catch(() => ({}))) as {
        voucher?: MintVoucherInput;
        voucherSignature?: string;
        metadataURI?: string;
        detail?: string;
        title?: string;
      };
      if (!res.ok || !json.voucher || !json.voucherSignature || !json.metadataURI) {
        throw new Error(json.detail ?? json.title ?? `Migration claim rejected (${res.status})`);
      }
      const config = getWagmiConfig();
      runTx({
        kind: "migration-claim",
        title: `Migrate ${agentName} to the V2 identity`,
        payload: { agentId },
        chainId: json.voucher.chainId,
        summary: [
          { label: "Operation", value: `Legacy token #${legacyTokenId || "?"} → V2 replacement` },
          { label: "Standard", value: "ERC-721 · AgentIdentityNFTV2 (migration voucher)" },
          { label: "Royalty", value: `${royaltyBps / 100}% (ERC-2981)` },
          { label: "Legacy token", value: "preserved as read-only claim history" },
        ],
        send: () => mintIdentityWithVoucherOnChain(config, json.voucher!, json.voucherSignature!, json.metadataURI!, owner as Address, royaltyBps),
        onSuccess: () => {
          toast({ kind: "success", title: "Identity migrated to V2", body: `${agentName} now uses its V2 replacement token.` });
          router.refresh();
        },
      });
    } catch (e) {
      toast({ kind: "error", title: "Migration claim failed", body: e instanceof Error ? e.message : "Try again" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-gold/35 bg-gold/[0.05] p-4" data-migration-claim="pending">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <MicroLabel bright>Legacy V1 identity — V2 migration available</MicroLabel>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted">
            The chain now runs the voucher-enforced V2 suite. This agent still points at legacy token #{legacyTokenId || "?"}.
            {isOwner
              ? " Submit a migration claim to mint the V2 replacement token for the same agent identity; your legacy token is preserved in claim history and never rewritten."
              : " Only the current owner can submit the V2 replacement claim."}
          </p>
        </div>
        {isOwner && (
          <Button size="sm" variant="gold" onClick={() => void claim()} disabled={busy} icon={busy ? <Loader2 className="size-3.5 animate-spin" /> : <ArrowRightLeft className="size-3.5" />}>
            {busy ? "Preparing voucher…" : "Claim V2 identity"}
          </Button>
        )}
      </div>
    </div>
  );
}
