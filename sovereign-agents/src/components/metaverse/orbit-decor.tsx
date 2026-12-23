"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/* ── animated orbital rings for the metaverse hero ── */

export function OrbitDecor({ className }: { className?: string }) {
  return (
    <div className={cn("pointer-events-none absolute", className)} aria-hidden="true">
      {/* outer ring */}
      <motion.div
        className="absolute inset-0 rounded-full border border-line/60"
        animate={{ rotate: 360 }}
        transition={{ duration: 70, repeat: Infinity, ease: "linear" }}
      >
        <span className="absolute left-1/2 top-0 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_12px_#2ee6a8]" />
        <span className="absolute bottom-[12%] left-[8%] size-1 rounded-full bg-cyanx/80 shadow-[0_0_8px_#3fd9ff]" />
      </motion.div>
      {/* middle ring */}
      <motion.div
        className="absolute inset-[13%] rounded-full border border-line/45"
        animate={{ rotate: -360 }}
        transition={{ duration: 48, repeat: Infinity, ease: "linear" }}
      >
        <span className="absolute bottom-0 left-1/2 size-1 -translate-x-1/2 translate-y-1/2 rounded-full bg-violet shadow-[0_0_10px_#8f7bff]" />
        <span className="absolute right-[6%] top-[16%] size-1.5 rounded-full bg-cyanx shadow-[0_0_10px_#3fd9ff]" />
      </motion.div>
      {/* inner dashed ring */}
      <motion.div
        className="absolute inset-[28%] rounded-full border border-dashed border-line/35"
        animate={{ rotate: 360 }}
        transition={{ duration: 32, repeat: Infinity, ease: "linear" }}
      >
        <span className="absolute left-1/2 top-0 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-magenta shadow-[0_0_10px_#e879f9]" />
      </motion.div>
      {/* core */}
      <div className="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-spectrum shadow-[0_0_22px_rgba(46,230,168,0.9)]" />
      <div className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/10 blur-xl" />
    </div>
  );
}
