"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ExternalLink, Loader2, ShieldAlert, X, Zap } from "lucide-react";
import { useWallet } from "@/stores/wallet";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { chainById } from "@/lib/catalog";
import type { TxRecord } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PUBLIC_CHAIN } from "@/lib/chain/public-config";

export interface TxRequest {
  kind: string;
  title: string;
  summary: { label: string; value: string }[];
  valueEth?: number;
  payload?: Record<string, unknown>;
  chainId?: number;
  /**
   * Optional custom broadcaster: performs the real wallet interaction
   * (e.g. wagmi writeContract / sendTransaction) and returns the on-chain
   * transaction hash. When omitted the request is rejected: there is no
   * server-side fallback that fabricates transactions.
   */
  send?: () => Promise<`0x${string}`>;
  onSuccess?: (tx: TxRecord) => void;
}

type Phase = "review" | "signing" | "broadcast" | "confirming" | "confirmed" | "failed";

export function useTxRunner() {
  const [request, setRequest] = useState<TxRequest | null>(null);
  const runTx = (req: TxRequest) => setRequest(req);
  return { request, setRequest, runTx };
}

export function TransactionFlow({
  request,
  setRequest,
}: {
  request: TxRequest | null;
  setRequest: (r: TxRequest | null) => void;
}) {
  const address = useWallet((s) => s.address);
  const chainId = useWallet((s) => s.chainId);
  const { toast } = useToast();
  const [phase, setPhase] = useState<Phase>("review");
  const [tx, setTx] = useState<TxRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const firedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reset = () => {
    setRequest(null);
    setPhase("review");
    setTx(null);
    setError(null);
    firedRef.current = false;
    if (pollRef.current) clearInterval(pollRef.current);
    if (timerRef.current) clearTimeout(timerRef.current);
  };

  useEffect(() => () => void (pollRef.current && clearInterval(pollRef.current)), []);

  const broadcast = async () => {
    if (!request) return;
    if (!address) {
      setError("Connect a wallet before signing this transaction.");
      setPhase("failed");
      return;
    }
    if (!request.send) {
      setError("This action does not have an on-chain broadcaster attached.");
      setPhase("failed");
      return;
    }
    setError(null);
    setPhase("signing");
    try {
      // 1. wallet signs & broadcasts the real transaction
      const hash = await request.send();
      setPhase("broadcast");
      const placeholder: TxRecord = {
        hash,
        kind: request.kind,
        title: request.title,
        from: address,
        to: PUBLIC_CHAIN.contracts.marketplace,
        valueEth: request.valueEth ?? 0,
        chainId: request.chainId ?? chainId,
        status: "pending",
        createdAt: Date.now(),
        summary: request.summary,
      };
      setTx(placeholder);
      setPhase("confirming");

      // 2. wait for the on-chain receipt, then ask the server to verify + apply
      const started = Date.now();
      const poll = async () => {
        try {
          const res = await fetch("/api/tx", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind: request.kind,
              hash,
              title: request.title,
              valueEth: request.valueEth ?? 0,
              chainId: request.chainId ?? chainId,
              summary: request.summary,
              payload: request.payload,
            }),
          });
          if (res.status === 404 || res.status === 425) {
            // receipt not yet available / not yet mined — keep polling
            if (Date.now() - started > 90_000) throw new Error("Timed out waiting for on-chain confirmation");
            return;
          }
          if (!res.ok) {
            const problem = (await res.json().catch(() => ({}))) as { detail?: string; title?: string };
            throw new Error(problem.detail ?? problem.title ?? "Transaction verification failed");
          }
          const { tx: applied } = (await res.json()) as { tx: TxRecord };
          if (pollRef.current) clearInterval(pollRef.current);
          setTx(applied);
          if (!firedRef.current) {
            firedRef.current = true;
            setPhase("confirmed");
            toast({ kind: "success", title: "Transaction confirmed", body: `${request.title} confirmed on-chain` });
            request.onSuccess?.(applied);
          }
        } catch (e) {
          if (pollRef.current) clearInterval(pollRef.current);
          setError(e instanceof Error ? e.message : "Transaction failed");
          setPhase("failed");
        }
      };
      await poll();
      if (phase !== "failed") pollRef.current = setInterval(poll, 1500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Transaction failed");
      setPhase("failed");
    }
  };

  const chain = chainById(PUBLIC_CHAIN.chainId ?? tx?.chainId ?? chainId);
  const open = !!request;

  return (
    <Modal open={open} onClose={phase === "review" || phase === "failed" ? reset : undefined} eyebrow="Transaction" title={request?.title}>
      {/* phase indicator */}
      <div className="mb-6 flex items-center gap-2">
        {(["review", "signing", "broadcast", "confirming", "confirmed"] as Phase[]).map((p, i) => {
          const active = phase === p;
          const done = ["review", "signing", "broadcast", "confirming", "confirmed"].indexOf(phase) > i;
          return (
            <div key={p} className="flex flex-1 items-center gap-2">
              <div
                className={cn(
                  "h-1 flex-1 rounded-full transition-all duration-500",
                  active ? "bg-spectrum" : done ? "bg-accent/70" : "bg-line"
                )}
              />
            </div>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {phase === "review" && (
          <motion.div key="review" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <div className="space-y-2.5 rounded-xl border border-line bg-obsidian/50 p-4">
              {(request?.summary ?? []).map((s) => (
                <div key={s.label} className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="text-muted">{s.label}</span>
                  <span className="text-right font-medium text-ink">{s.value}</span>
                </div>
              ))}
              <div className="border-t border-line pt-2.5">
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="text-muted">Network</span>
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <span className="size-1.5 rounded-full" style={{ background: chain.color }} />
                    {chain.name} (chain {chain.id})
                  </span>
                </div>
                <div className="mt-1 flex items-baseline justify-between gap-4 text-sm">
                  <span className="text-muted">Signer</span>
                  <span className="font-mono text-xs text-ink">{address ? `${address.slice(0, 10)}…${address.slice(-6)}` : "not connected"}</span>
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-line bg-raised/30 px-4 py-3">
              <Zap className="mt-0.5 size-3.5 shrink-0 text-gold" />
              <p className="text-[11px] leading-relaxed text-faint">
                Your wallet will sign and broadcast a real transaction on {chain.name}. The platform verifies the on-chain receipt before updating its records.
              </p>
            </div>
            <div className="mt-5 flex gap-3">
              <button
                onClick={reset}
                className="h-11 flex-1 rounded-xl border border-line text-sm font-medium text-muted transition-colors hover:text-ink"
              >
                Cancel
              </button>
              <button
                onClick={broadcast}
                disabled={!request?.send}
                className="h-11 flex-[1.6] rounded-xl bg-spectrum text-sm font-semibold text-void shadow-[0_0_28px_-6px_rgba(46,230,168,0.6)] transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Sign &amp; Send
              </button>
            </div>
          </motion.div>
        )}

        {(phase === "signing" || phase === "broadcast") && (
          <motion.div key="waiting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center py-10 text-center">
            <div className="relative">
              <div className="absolute inset-0 animate-ping rounded-full bg-accent/20" />
              <div className="relative flex size-16 items-center justify-center rounded-full border border-accent/40 bg-accent/10">
                <Loader2 className="size-6 animate-spin text-accent" />
              </div>
            </div>
            <p className="mt-6 font-display text-lg font-semibold text-ink">
              {phase === "signing" ? "Waiting for wallet signature" : "Broadcasting transaction"}
            </p>
            <p className="mt-2 font-mono text-xs text-faint">
              {phase === "signing" ? "confirm in your wallet…" : "sent to the network — awaiting receipt…"}
            </p>
          </motion.div>
        )}

        {phase === "confirming" && tx && (
          <motion.div key="confirming" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="py-4">
            <TxReceipt tx={tx} live />
            <div className="mt-5">
              <div className="mb-2 flex justify-between font-mono text-[10px] text-faint">
                <span>AWAITING ON-CHAIN RECEIPT</span>
                <span className="text-gold animate-blink">● {tx.status.toUpperCase()}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-raised">
                <motion.div className="h-full bg-spectrum" initial={{ width: "6%" }} animate={{ width: "78%" }} transition={{ duration: 5.5 }} />
              </div>
            </div>
          </motion.div>
        )}

        {phase === "confirmed" && tx && (
          <motion.div key="confirmed" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="py-2">
            <div className="flex flex-col items-center text-center">
              <div className="flex size-14 items-center justify-center rounded-full border border-accent/50 bg-accent/10 shadow-[0_0_40px_-8px_rgba(46,230,168,0.8)]">
                <Check className="size-6 text-accent" />
              </div>
              <p className="mt-4 font-display text-lg font-semibold text-ink">Transaction confirmed</p>
              <p className="mt-1 text-xs text-muted">Receipt verified on-chain · state updated</p>
            </div>
            <div className="mt-5">
              <TxReceipt tx={tx} />
            </div>
            <div className="mt-5 flex gap-3">
              <a
                href={`/scan/${tx.hash}`}
                target="_blank"
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium text-muted transition-colors hover:border-cyanx/40 hover:text-cyanx"
              >
                View receipt <ExternalLink className="size-3.5" />
              </a>
              <button
                onClick={reset}
                className="h-11 flex-1 rounded-xl bg-spectrum text-sm font-semibold text-void transition-all hover:brightness-110"
              >
                Done
              </button>
            </div>
          </motion.div>
        )}

        {phase === "failed" && (
          <motion.div key="failed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center py-8 text-center">
            <div className="flex size-14 items-center justify-center rounded-full border border-danger/50 bg-danger/10">
              <X className="size-6 text-danger" />
            </div>
            <p className="mt-4 font-display text-lg font-semibold text-ink">Transaction failed</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{error ?? "The transaction reverted — no state changed."}</p>
            <div className="mt-5 flex gap-3">
              <button onClick={reset} className="h-11 flex-1 rounded-xl border border-line px-6 text-sm font-medium text-muted hover:text-ink">
                Dismiss
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}

export function TxReceipt({ tx, live }: { tx: TxRecord; live?: boolean }) {
  const rows: [string, string][] = [
    ["Status", live ? "confirming…" : "confirmed"],
    ["Tx hash", `${tx.hash.slice(0, 12)}…${tx.hash.slice(-8)}`],
    ["Block", tx.blockNumber ? `#${tx.blockNumber.toLocaleString()}` : "pending"],
    ["From", `${tx.from.slice(0, 10)}…`],
    ["Value", `${tx.valueEth} ETH`],
    ["Gas", tx.gasGwei ? `${tx.gasGwei.toFixed(1)} gwei` : "on receipt"],
  ];
  return (
    <div className="space-y-2 rounded-xl border border-line bg-obsidian/50 p-4">
      {rows.map(([k, v]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 text-xs">
          <span className="text-faint">{k}</span>
          <span className="font-mono text-ink">{v}</span>
        </div>
      ))}
      <div className="flex items-center justify-between border-t border-line pt-2 text-xs">
        <span className="text-faint">Explorer</span>
        <a href={`/scan/${tx.hash}`} target="_blank" className="flex items-center gap-1 text-cyanx hover:underline">
          Sovereign Scan <ExternalLink className="size-3" />
        </a>
      </div>
    </div>
  );
}

export { ShieldAlert };
