"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/** SSR-safe "are we on the client" without setState-in-effect. */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );
}

/** SSR-safe online status derived from browser events. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (cb: () => void) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true
  );
}

/** Scroll-past threshold, SSR-safe, without setState-in-effect. */
export function useScrolledPast(threshold = 24): boolean {
  return useSyncExternalStore(
    (cb: () => void) => {
      window.addEventListener("scroll", cb, { passive: true });
      return () => window.removeEventListener("scroll", cb);
    },
    () => window.scrollY > threshold,
    () => false
  );
}
