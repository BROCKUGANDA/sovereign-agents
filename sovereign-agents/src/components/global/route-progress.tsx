"use client";

import { AnimatePresence, motion } from "framer-motion";
import { usePathname } from "next/navigation";

/** Top progress bar that animates on every route change (state-free). */
export function RouteProgress() {
  const pathname = usePathname();

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[140] h-0.5">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={pathname}
          initial={{ width: "0%", opacity: 1 }}
          animate={{ width: ["0%", "86%", "100%"], opacity: [1, 1, 0] }}
          transition={{ duration: 0.9, times: [0, 0.7, 1], ease: "easeOut" }}
          className="h-full bg-spectrum shadow-[0_0_12px_rgba(46,230,168,0.8)]"
        />
      </AnimatePresence>
    </div>
  );
}
