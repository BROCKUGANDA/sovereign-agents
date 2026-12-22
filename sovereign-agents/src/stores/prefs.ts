"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeMode = "system" | "dark" | "light";
export type FontScale = "normal" | "large" | "xlarge";
export type MotionPref = "system" | "reduced" | "full";
export type ConsentState = "unknown" | "accepted" | "declined";

export interface RecentItem {
  type: "agent" | "collection" | "creator" | "listing";
  id: string;
  name: string;
  href: string;
  at: number;
}

interface PrefsState {
  /* theme */
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  cycleTheme: () => void;
  /* WCAG preferences */
  fontScale: FontScale;
  setFontScale: (f: FontScale) => void;
  highContrast: boolean;
  setHighContrast: (v: boolean) => void;
  motion: MotionPref;
  setMotion: (m: MotionPref) => void;
  /* GDPR consent */
  consent: ConsentState;
  setConsent: (c: ConsentState) => void;
  /* discovery */
  favorites: string[]; // agent ids
  toggleFavorite: (id: string) => void;
  isFavorite: (id: string) => boolean;
  watchlist: string[]; // listing ids
  toggleWatch: (id: string) => void;
  compare: string[]; // agent ids, max 4
  toggleCompare: (id: string) => void;
  clearCompare: () => void;
  exploreView: "grid" | "list";
  setExploreView: (v: "grid" | "list") => void;
  /* history */
  recentlyViewed: RecentItem[];
  pushRecent: (item: Omit<RecentItem, "at">) => void;
  recentSearches: string[];
  pushSearch: (q: string) => void;
  clearSearches: () => void;
  /* destination favorites (metaverse) */
  destinationFavorites: string[];
  toggleDestination: (id: string) => void;
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set, get) => ({
      theme: "dark",
      setTheme: (theme) => set({ theme }),
      cycleTheme: () => {
        const order: ThemeMode[] = ["dark", "light", "system"];
        const cur = get().theme;
        set({ theme: order[(order.indexOf(cur) + 1) % order.length] });
      },
      fontScale: "normal",
      setFontScale: (fontScale) => set({ fontScale }),
      highContrast: false,
      setHighContrast: (highContrast) => set({ highContrast }),
      motion: "system",
      setMotion: (motion) => set({ motion }),
      consent: "unknown",
      setConsent: (consent) => set({ consent }),
      favorites: [],
      toggleFavorite: (id) =>
        set((s) => ({
          favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [id, ...s.favorites],
        })),
      isFavorite: (id) => get().favorites.includes(id),
      watchlist: [],
      toggleWatch: (id) =>
        set((s) => ({
          watchlist: s.watchlist.includes(id) ? s.watchlist.filter((x) => x !== id) : [id, ...s.watchlist],
        })),
      compare: [],
      toggleCompare: (id) =>
        set((s) => {
          if (s.compare.includes(id)) return { compare: s.compare.filter((x) => x !== id) };
          if (s.compare.length >= 4) return { compare: [...s.compare.slice(1), id] };
          return { compare: [...s.compare, id] };
        }),
      clearCompare: () => set({ compare: [] }),
      exploreView: "grid",
      setExploreView: (exploreView) => set({ exploreView }),
      recentlyViewed: [],
      pushRecent: (item) =>
        set((s) => {
          const rest = s.recentlyViewed.filter((x) => !(x.type === item.type && x.id === item.id));
          return { recentlyViewed: [{ ...item, at: Date.now() }, ...rest].slice(0, 12) };
        }),
      recentSearches: [],
      pushSearch: (q) =>
        set((s) => ({
          recentSearches: [q, ...s.recentSearches.filter((x) => x !== q)].slice(0, 8),
        })),
      clearSearches: () => set({ recentSearches: [] }),
      destinationFavorites: [],
      toggleDestination: (id) =>
        set((s) => ({
          destinationFavorites: s.destinationFavorites.includes(id)
            ? s.destinationFavorites.filter((x) => x !== id)
            : [id, ...s.destinationFavorites],
        })),
    }),
    {
      name: "sovereign-prefs",
      skipHydration: true,
      partialize: (s) => ({
        theme: s.theme,
        fontScale: s.fontScale,
        highContrast: s.highContrast,
        motion: s.motion,
        consent: s.consent,
        favorites: s.favorites,
        watchlist: s.watchlist,
        compare: s.compare,
        exploreView: s.exploreView,
        recentlyViewed: s.recentlyViewed,
        recentSearches: s.recentSearches,
        destinationFavorites: s.destinationFavorites,
      }),
    }
  )
);
