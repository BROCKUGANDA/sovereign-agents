"use client";

import { useCallback, useEffect, useState } from "react";

/* Tiny client-side data hook used by dashboard + admin consoles.
   Fetches JSON on mount (and whenever the url / reload key changes),
   exposing loading / error / refetch so pages can render Skeletons first.
   setState is only ever called from async continuations, never
   synchronously inside the effect body. */

export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Request failed (${res.status})`);
        return (await res.json()) as T;
      })
      .then((json) => {
        if (cancelled) return;
        setData(json);
        setError(null);
        setLoading(false);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : "Failed to load data");
        setData(null);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [url, reloadKey]);

  const refetch = useCallback(() => setReloadKey((k) => k + 1), []);

  return { data, loading, error, refetch };
}

/* Deterministic pseudo-random series generator (stable across renders) */
export function series(seed: number, points: number, base: number, variance: number): number[] {
  let s = seed;
  const next = () => {
    s = (s * 16807 + 49297) % 233280;
    return s / 233280;
  };
  return Array.from({ length: points }, (_, i) => {
    const trend = 1 + (i / points) * 0.35;
    return Math.round((base * trend + (next() - 0.4) * variance) * 100) / 100;
  });
}
