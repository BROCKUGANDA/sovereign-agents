"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Accessible modal dialog built on Radix Dialog (WAI-ARIA dialog pattern).
 * Radix handles focus trapping, Escape-to-close, aria-modal/aria-labelledby,
 * scroll locking and focus restoration. Same public props as before:
 * open / onClose / title / eyebrow / children / wide / className / labelledBy.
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
  const autoId = useId();
  const titleId = labelledBy ?? autoId;
  const dismissable = !!onClose;

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && onClose) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-void/80 backdrop-blur-md data-[state=open]:animate-in" />
        <Dialog.Content
          aria-labelledby={title ? titleId : undefined}
          aria-describedby={undefined}
          onPointerDownOutside={(e) => {
            if (!dismissable) e.preventDefault();
          }}
          onEscapeKeyDown={(e) => {
            if (!dismissable) e.preventDefault();
          }}
          className="fixed inset-0 z-[100] flex items-end justify-center p-4 outline-none sm:items-center sm:p-6"
        >
          <motion.div
            initial={{ opacity: 0, y: 26, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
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
                    <Dialog.Title
                      id={titleId}
                      className="font-display text-xl font-semibold tracking-tight text-ink"
                    >
                      {title}
                    </Dialog.Title>
                  )}
                </div>
                {dismissable && (
                  <Dialog.Close
                    className="touch-target rounded-lg border border-line p-1.5 text-faint transition-colors hover:border-line hover:text-ink"
                    aria-label="Close dialog"
                  >
                    <X className="size-4" />
                  </Dialog.Close>
                )}
              </div>
            )}
            <div className="px-6 py-5">{children}</div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
