"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Accessible modal dialog (WCAG 2.1 / WAI-ARIA dialog pattern):
 * role=dialog + aria-modal, focus is trapped while open, Escape closes,
 * focus is restored to the invoking element on close.
 */
export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  children,
  wide,
  className,
  labelledBy,
}: {
  open: boolean;
  onClose?: () => void;
  title?: ReactNode;
  eyebrow?: string;
  children: ReactNode;
  wide?: boolean;
  className?: string;
  labelledBy?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const headingId = labelledBy ?? titleId;

  const trap = useCallback(
    (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !panelRef.current) return;
      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (n) => n.offsetParent !== null || n === document.activeElement
      );
      if (nodes.length === 0) {
        e.preventDefault();
        panelRef.current.focus();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey && (active === first || !panelRef.current.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    },
    []
  );

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose?.();
      }
      trap(e);
    };
    window.addEventListener("keydown", onKey, true);
    document.body.style.overflow = "hidden";
    // move focus into the dialog
    requestAnimationFrame(() => {
      if (!panelRef.current) return;
      const target = panelRef.current.querySelector<HTMLElement>(FOCUSABLE) ?? panelRef.current;
      target.focus({ preventScroll: true });
    });
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = "";
      restoreRef.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose, trap]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-end justify-center p-4 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-void/80 backdrop-blur-md" onClick={onClose} aria-hidden="true" />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? headingId : undefined}
            tabIndex={-1}
            initial={{ opacity: 0, y: 26, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className={cn(
              "relative max-h-[88vh] w-full overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-gradient-to-b from-panel to-obsidian shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] outline-none sm:rounded-2xl",
              wide ? "max-w-3xl" : "max-w-lg",
              className
            )}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
            {(title || eyebrow) && (
              <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
                <div>
                  {eyebrow && <div className="micro mb-1.5 text-accent">{eyebrow}</div>}
                  {title && (
                    <h3 id={headingId} className="font-display text-xl font-semibold tracking-tight text-ink">
                      {title}
                    </h3>
                  )}
                </div>
                {onClose && (
                  <button
                    onClick={onClose}
                    className="touch-target rounded-lg border border-line p-1.5 text-faint transition-colors hover:border-line hover:text-ink"
                    aria-label="Close dialog"
                  >
                    <X className="size-4" />
                  </button>
                )}
              </div>
            )}
            <div className="px-6 py-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
