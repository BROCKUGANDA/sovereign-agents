"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWallet } from "@/stores/wallet";
import { validateContributorShares } from "@/lib/genesis";
import type { GenesisContributor, ProvenanceCompletionField, ProvenanceGap } from "@/lib/types";
import { cn } from "@/lib/utils";

const FIELD_META: Record<ProvenanceCompletionField, { label: string; hint: string }> = {
  parentTemplateId: { label: "Parent template / parent agent", hint: "The template id or minted parent agent id this derivative was built from." },
  importedFrom: { label: "Imported from", hint: "External framework or runtime of origin, e.g. 'langgraph-runtime-v2'." },
  contributors: { label: "Contributors", hint: "Contributor addresses and royalty shares in basis points (10000 = 100%). Total must not exceed 100%." },
};

/** Owner-only append-only provenance attestation; the sealed genesis record is never rewritten. */
export function ProvenanceCompleter({ agentId, gaps, owner }: { agentId: string; gaps: ProvenanceGap[]; owner: string }) {
  const router = useRouter();
  const address = useWallet((s) => s.address);
  const attestable = gaps.filter((g): g is ProvenanceGap & { field: ProvenanceCompletionField } => g.field !== "tokenId");
  const [field, setField] = useState<ProvenanceCompletionField>(attestable[0]?.field ?? "parentTemplateId");
  const [text, setText] = useState("");
  const [rows, setRows] = useState<GenesisContributor[]>([{ address: address ?? "", bps: 10_000, role: "creator" }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (attestable.length === 0) return null;
  const active = attestable.find((g) => g.field === field) ?? attestable[0];
  const meta = FIELD_META[active.field];
  const sharesError = field === "contributors" ? validateContributorShares(rows) : null;
  const total = rows.reduce((s, r) => s + (Number(r.bps) || 0), 0);
  const canSubmit = !busy && (field === "contributors" ? !sharesError : text.trim().length > 0);
  const isOwner = !!address && address.toLowerCase() === owner.toLowerCase();

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const value = field === "contributors" ? rows.filter((r) => r.address.trim()).map((r) => ({ ...r, bps: Number(r.bps), address: r.address.trim().toLowerCase(), role: r.role.trim() || "contributor" })) : text.trim();
      const res = await fetch(`/api/agents/${agentId}/genesis/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field, value }),
      });
      const json = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
      if (!res.ok) throw new Error(json.detail ?? json.title ?? `Attestation rejected (${res.status})`);
      setDone(true);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Attestation failed");
    } finally {
      setBusy(false);
    }
  };

  const inputCls = "w-full rounded-lg border border-line bg-void/60 px-3 py-2 text-sm text-ink outline-none focus:border-accent/60";
  return (
    <div className="mt-4 rounded-xl border border-gold/40 bg-gold/[0.06] p-4" data-provenance-completer>
      <div className="flex items-center gap-2 text-sm font-medium text-gold">
        <ShieldCheck className="size-4" aria-hidden="true" /> Complete provenance (owner attestation)
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">
        Missing provenance stays flagged until the agent owner attests it. Attestations are append-only history: the sealed genesis record is never rewritten.
      </p>
      {done ? (
        <p className="mt-3 text-sm text-accent" role="status">Attestation recorded. The Passport has been updated; remaining gaps (if any) are still listed above.</p>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Provenance field to complete">
            {attestable.map((g) => (
              <button
                key={g.field}
                type="button"
                role="radio"
                aria-checked={field === g.field}
                onClick={() => setField(g.field as ProvenanceCompletionField)}
                className={cn("rounded-lg border px-3 py-1.5 text-xs transition-colors", field === g.field ? "border-gold/60 bg-gold/10 text-gold" : "border-line text-muted hover:text-ink")}
              >
                {FIELD_META[g.field as ProvenanceCompletionField].label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-faint">{meta.hint}</p>
          {field === "contributors" ? (
            <div className="space-y-2">
              {rows.map((row, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[1fr_110px_110px_auto]">
                  <input className={inputCls} value={row.address} placeholder="0x contributor address" aria-label={`Contributor ${i + 1} address`} onChange={(e) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, address: e.target.value } : r)))} />
                  <input className={inputCls} type="number" min={0} max={10000} value={row.bps} aria-label={`Contributor ${i + 1} royalty bps`} onChange={(e) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, bps: Number(e.target.value) } : r)))} />
                  <input className={inputCls} value={row.role} placeholder="role" aria-label={`Contributor ${i + 1} role`} onChange={(e) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, role: e.target.value } : r)))} />
                  <button type="button" className="self-center px-2 text-xs text-faint hover:text-danger disabled:opacity-30" disabled={rows.length === 1} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label={`Remove contributor ${i + 1}`}>remove</button>
                </div>
              ))}
              <div className="flex items-center justify-between">
                <button type="button" className="text-xs text-accent hover:underline" disabled={rows.length >= 8} onClick={() => setRows((rs) => [...rs, { address: "", bps: 0, role: "contributor" }])}>+ Add contributor</button>
                <span className={cn("font-mono text-[11px]", sharesError ? "text-danger" : "text-faint")}>total {(total / 100).toFixed(2)}%</span>
              </div>
              {sharesError && <p className="text-xs text-danger" role="alert">{sharesError}</p>}
            </div>
          ) : (
            <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder={meta.label} aria-label={meta.label} />
          )}
          {error && <p className="text-xs text-danger" role="alert">{error}</p>}
          <Button size="sm" variant="primary" onClick={() => void submit()} disabled={!canSubmit || !isOwner} icon={busy ? <Loader2 className="size-3.5 animate-spin" /> : <ShieldCheck className="size-3.5" />}>
            Attest as owner
          </Button>
          {!isOwner && <p className="text-[11px] text-faint">Connect the owner wallet ({owner.slice(0, 6)}…{owner.slice(-4)}) to close this gap. Anyone can read it; only the owner can attest it.</p>}
        </div>
      )}
    </div>
  );
}
