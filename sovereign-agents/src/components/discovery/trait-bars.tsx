"use client";

import { motion } from "framer-motion";

/* ── animated trait progress bars (label + value 0..100) ── */

export function TraitBars({ items }: { items: { label: string; value: number }[] }) {
  if (!items.length) return null;
  return (
    <div className="space-y-5">
      {items.map((t, i) => (
        <div key={t.label}>
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted">{t.label}</span>
            <span className="font-mono text-xs text-accent">{t.value}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
            <motion.div
              className="h-full rounded-full bg-spectrum"
              initial={{ width: 0 }}
              whileInView={{ width: `${Math.min(100, t.value)}%` }}
              viewport={{ once: true, margin: "-20px" }}
              transition={{ duration: 0.9, delay: 0.1 + i * 0.12, ease: [0.21, 0.6, 0.35, 1] }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
