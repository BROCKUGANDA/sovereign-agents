"use client";

import { AnimatePresence, motion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** Top progress bar that animates on every route change. */
export function RouteProgress() {
  const pathname = usePathname();
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");

  useEffect(() => {
    setState("loading");
    const t1 = setTimeout(() => setState("done"), 420);
    const t2 = setTimeout(() => setState("idle"), 780);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [pathname]);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[140] h-0.5">
      <AnimatePresence>
        {state !== "idle" && (
          <motion.div
            key={pathname + state}
            initial={{ width: "0%", opacity: 1 }}
            animate={{ width: state === "done" ? "100%" : "86%" }}
            transition={{ duration: state === "done" ? 0.22 : 0.5, ease: "easeOut" }}
            className="h-full bg-spectrum shadow-[0_0_12px_rgba(46,230,168,0.8)]"
            style={{ opacity: state === "done" ? 0 : 1, transition: "opacity 0.3s" }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
