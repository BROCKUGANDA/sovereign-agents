"use client";

import { usePathname } from "next/navigation";

/** Top progress bar that animates on every route change (state-free, no JS animation lib). */
export function RouteProgress() {
  const pathname = usePathname();

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-0 z-[140] h-0.5">
      <div
        key={pathname}
        className="route-progress h-full bg-spectrum shadow-[0_0_12px_rgba(46,230,168,0.8)]"
      />
    </div>
  );
}
