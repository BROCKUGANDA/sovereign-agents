"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CloudOff, Loader2, Save } from "lucide-react";
import { Stepper } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useDraft } from "@/stores/draft";

/* ── wizard step map ─────────────────────────────────────── */

export const WIZARD_STEPS = [
  { id: "identity", label: "Identity" },
  { id: "appearance", label: "Appearance" },
  { id: "capabilities", label: "Capabilities" },
  { id: "metadata", label: "Metadata" },
  { id: "review", label: "Review" },
] as const;

export function stepIndexFor(pathname: string): number {
  return WIZARD_STEPS.findIndex((s) => pathname === `/create/${s.id}`);
}

/* hydration-safe mount flag (no setState-in-effect) */
const emptySubscribe = () => () => {};
export function useMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

/* ── autosave status ────────────────────────────────────
   The draft store already persists to localStorage (zustand
   persist). This subscribes to the store and surfaces the
   write lifecycle: Saving… → Saved · hh:mm (or Unsaved
   changes if the persisted copy cannot be verified). */

type SaveStatus = "idle" | "saving" | "saved" | "error";

const DRAFT_STORAGE_KEY = "sovereign-draft";

function clockLabel(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function AutosaveIndicator() {
  const mounted = useMounted();
  /* the draft store rehydrates from localStorage on the client, so the
     persisted updatedAt seeds the “saved” label without an effect */
  const draftUpdatedAt = useDraft((s) => s.draft.updatedAt);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    /* every draft mutation flips to “saving”, then the debounced probe
       confirms the persisted copy and stamps the save time */
    const unsubscribe = useDraft.subscribe((state, prev) => {
      if (state.draft === prev.draft) return;
      setStatus("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        try {
          const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
          if (!raw) throw new Error("draft missing from storage");
          setSavedAt(Date.now());
          setStatus("saved");
        } catch {
          setStatus("error");
        }
      }, 650);
    });

    return () => {
      unsubscribe();
      clearTimeout(timer.current);
    };
  }, []);

  let label = "draft auto-saved locally";
  if (status === "saving") label = "saving…";
  else if (status === "error") label = "unsaved changes";
  else if (status === "saved" && savedAt !== null) label = `saved · ${clockLabel(savedAt)}`;
  else if (draftUpdatedAt) label = `saved · ${clockLabel(new Date(draftUpdatedAt).getTime())}`;

  return (
    <div
      className="flex items-center gap-2 text-faint"
      aria-live="polite"
      aria-label={`Draft autosave status: ${label}`}
    >
      {status === "saving" ? (
        <Loader2 className="size-3.5 animate-spin text-gold" />
      ) : status === "error" ? (
        <CloudOff className="size-3.5 text-danger" />
      ) : (
        <Save className="size-3.5" />
      )}
      <span className="micro !tracking-[0.18em]">{mounted ? label : "draft auto-saved locally"}</span>
    </div>
  );
}

/* ── draft-restored detection (wizard landing step) ───────
   When the wizard mounts on its first step with a persisted
   draft, announce it once via toast + pill so operators know
   their previous session was kept. */

function DraftRestoredBadge() {
  const mounted = useMounted();
  const draftName = useDraft((s) => s.draft.name);
  const capabilityCount = useDraft((s) => s.draft.capabilities.length);
  const { toast } = useToast();
  const fired = useRef(false);

  useEffect(() => {
    if (!mounted || fired.current) return;
    if (!draftName.trim() && capabilityCount === 0) return;
    fired.current = true;
    toast({
      kind: "info",
      title: "Draft restored",
      body: `Resuming “${draftName.trim() || "your draft"}” — every stage you configured was kept on this device.`,
    });
  }, [mounted, draftName, capabilityCount, toast]);

  if (!mounted || !draftName.trim()) return null;
  return (
    <Badge tone="accent" dot>
      draft restored
    </Badge>
  );
}

/* ── the shell: header + stepper + step content ──────────── */

export function WizardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const mounted = useMounted();
  const draftName = useDraft((s) => s.draft.name);
  const index = stepIndexFor(pathname);

  if (index < 0) return <>{children}</>;

  return (
    <div className="relative mx-auto max-w-7xl px-6 pb-40 pt-28 md:pt-32">
      {/* wizard header */}
      <div className="flex flex-col gap-6 border-b border-line pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <Link href="/create" className="micro transition-colors hover:text-accent" aria-label="Back to Identity Forge entry">
              ← identity forge
            </Link>
            <span className="micro text-faint">/</span>
            <span className="micro text-accent">
              stage {String(index + 1).padStart(2, "0")} · {WIZARD_STEPS[index].id}
            </span>
          </div>
          <h1 className="mt-3 font-display text-2xl font-semibold tracking-tight text-ink md:text-3xl">
            {mounted && draftName ? (
              <>
                Forge <span className="text-spectrum">{draftName}</span>
              </>
            ) : (
              <>
                Forging <span className="text-spectrum">a sovereign identity</span>
              </>
            )}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-faint">
          {index === 0 && <DraftRestoredBadge />}
          <AutosaveIndicator />
        </div>
      </div>

      <div className="mt-6">
        <Stepper steps={WIZARD_STEPS.map((s) => ({ id: s.id, label: s.label }))} current={index} />
      </div>

      {/* step content — each step renders its own sticky WizardFooter */}
      <div className="mt-10">{children}</div>
    </div>
  );
}

/* ── sticky footer bar rendered by the active step ───────── */

export function WizardFooter({
  canContinue = true,
  continueLabel,
  hint,
  validate,
  onContinue,
}: {
  canContinue?: boolean;
  continueLabel?: string;
  hint?: string;
  validate?: () => boolean;
  onContinue?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const index = stepIndexFor(pathname);
  const prevHref = index <= 0 ? "/create" : `/create/${WIZARD_STEPS[index - 1].id}`;
  const nextLabel = index >= 0 && index < WIZARD_STEPS.length - 1 ? WIZARD_STEPS[index + 1].label.toLowerCase() : null;

  const handleContinue = useCallback(() => {
    if (onContinue) {
      onContinue();
      return;
    }
    if (validate && !validate()) return;
    if (nextLabel) router.push(`/create/${WIZARD_STEPS[index + 1].id}`);
  }, [onContinue, validate, nextLabel, index, router]);

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-void/80 backdrop-blur-xl">
      <div className="shimmer-line absolute inset-x-0 top-0 h-px" />
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="md" href={prevHref} icon={<ArrowLeft className="size-4" />}>
            Back
          </Button>
          <span className="micro hidden !tracking-[0.18em] sm:inline">
            step {Math.max(1, index + 1)} / {WIZARD_STEPS.length}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="micro hidden !tracking-[0.18em] md:inline">{hint ?? (nextLabel ? `next · ${nextLabel}` : "final stage")}</span>
          <Button
            variant="primary"
            size="md"
            disabled={!canContinue}
            onClick={handleContinue}
            trailing={<ArrowRight className="size-4" />}
          >
            {continueLabel ?? "Continue"}
          </Button>
        </div>
      </div>
    </div>
  );
}
