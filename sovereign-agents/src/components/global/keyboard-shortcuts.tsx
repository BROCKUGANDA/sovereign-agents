"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Keyboard } from "lucide-react";
import { useUi } from "@/stores/ui";

const SHORTCUTS: { group: string; keys: { key: string; label: string }[] }[] = [
  {
    group: "Global",
    keys: [
      { key: "⌘K / Ctrl K", label: "Open command palette (global search)" },
      { key: "/", label: "Quick search" },
      { key: "?", label: "Show this shortcut reference" },
      { key: "Esc", label: "Close dialogs and menus" },
      { key: "t", label: "Cycle color theme" },
    ],
  },
  {
    group: "Go to",
    keys: [
      { key: "g h", label: "Home" },
      { key: "g e", label: "Explore agents" },
      { key: "g m", label: "Sovereign Exchange" },
      { key: "g s", label: "Agent Studio" },
      { key: "g d", label: "Dashboard" },
      { key: "g c", label: "Forge an agent" },
      { key: "g x", label: "Sovereign Scan" },
      { key: "g o", label: "Documentation" },
    ],
  },
];

export function ShortcutsOverlay() {
  const open = useUi((s) => s.shortcutsOpen);
  const setOpen = useUi((s) => s.setShortcutsOpen);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[130] flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard shortcuts"
          onClick={() => setOpen(false)}
        >
          <div className="absolute inset-0 bg-void/80 backdrop-blur-md" aria-hidden="true" />
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-panel to-obsidian shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
            <div className="flex items-center gap-3 border-b border-line px-6 py-4">
              <span className="flex size-9 items-center justify-center rounded-xl border border-accent/30 bg-accent/10 text-accent">
                <Keyboard className="size-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold tracking-tight text-ink">Keyboard shortcuts</h2>
                <p className="text-xs text-muted">Full keyboard operability — WCAG 2.1.1</p>
              </div>
            </div>
            <div className="max-h-[60vh] overflow-y-auto px-6 py-5">
              {SHORTCUTS.map((section) => (
                <section key={section.group} className="mb-5 last:mb-0" aria-label={section.group}>
                  <h3 className="micro mb-2.5 text-accent">{section.group}</h3>
                  <dl className="space-y-1">
                    {section.keys.map((k) => (
                      <div key={k.key + k.label} className="flex items-center justify-between gap-4 rounded-lg px-2 py-1.5 hover:bg-raised/40">
                        <dt className="text-[13px] text-muted">{k.label}</dt>
                        <dd>
                          <kbd className="rounded-md border border-line bg-raised/60 px-2 py-1 font-mono text-[11px] text-ink">{k.key}</kbd>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
            <div className="border-t border-line px-6 py-3 text-right">
              <button
                onClick={() => setOpen(false)}
                className="rounded-lg border border-line px-4 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent/40 hover:text-ink"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
