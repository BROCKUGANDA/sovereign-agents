"use client";

import { AnimatePresence, motion } from "framer-motion";
import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

/** Offline status banner — the app keeps working locally, changes queue. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const on = () => setOffline(true);
    const off = () => setOffline(false);
    setOffline(!navigator.onLine);
    window.addEventListener("offline", on);
    window.addEventListener("online", off);
    return () => {
      window.removeEventListener("offline", on);
      window.removeEventListener("online", off);
    };
  }, []);

  return (
    <AnimatePresence>
      {offline && (
        <motion.div
          initial={{ opacity: 0, y: -24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -24 }}
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 top-20 z-[125] mx-auto flex w-fit items-center gap-2 rounded-full border border-gold/40 bg-obsidian/90 px-4 py-2 shadow-[0_16px_40px_-14px_rgba(0,0,0,0.8)] backdrop-blur"
        >
          <WifiOff className="size-3.5 text-gold" aria-hidden="true" />
          <span className="text-xs font-medium text-ink">Offline</span>
          <span className="text-xs text-muted">— browsing cached pages, actions will sync</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
