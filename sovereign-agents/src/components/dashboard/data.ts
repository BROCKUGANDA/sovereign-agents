"use client";

import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";

/* Client-side data hook used by dashboard + admin consoles.
   Backed by TanStack Query: fetches JSON for the url, caches +
   dedupes identical queries, and exposes loading / error / refetch so
   pages can render Skeletons first. */

export function useApi<T>(url: string | null) {
  const query = useQuery<T>({
    queryKey: ["api", url],
    enabled: !!url,
    queryFn: async () => {
      const res = await fetch(url!);
      if (!res.ok) throw new Error(`Request failed (${res.status})`);
      return (await res.json()) as T;
    },
    staleTime: 15_000,
    retry: false,
  });

  const refetch = useCallback(() => {
    void query.refetch();
  }, [query]);

  return {
    data: url ? query.data ?? null : null,
    loading: !!url && query.isPending,
    error: query.error ? (query.error instanceof Error ? query.error.message : "Failed to load data") : null,
    refetch,
  };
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
