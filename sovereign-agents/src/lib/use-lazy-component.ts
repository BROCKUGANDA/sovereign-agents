"use client";

import { useEffect, useState, type ComponentType } from "react";

/**
 * Loads a client component only when `active` becomes true. Unlike
 * next/dynamic, the chunk is not referenced in the route preload graph until
 * the user actually opens the overlay, so heavy wallet/framer/tx code stays off
 * the initial page load.
 */
export function useLazyComponent<P extends object>(
  active: boolean,
  loader: () => Promise<ComponentType<P>>
): ComponentType<P> | null {
  const [Comp, setComp] = useState<ComponentType<P> | null>(null);
  useEffect(() => {
    if (!active || Comp) return;
    let cancelled = false;
    void loader().then((loaded) => {
      if (!cancelled) setComp(() => loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [active, Comp, loader]);
  return Comp;
}
