"use client";

import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Command, CornerDownLeft, Search, Sparkles, Compass, Repeat,
  Globe, Wand2, LayoutDashboard, FileText, Radar, BarChart3, Heart, GitCompare,
  BookOpen, Moon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useUi } from "@/stores/ui";
import { usePrefs } from "@/stores/prefs";
import { cn } from "@/lib/utils";

interface PaletteItem {
  id: string;
  group: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface SearchResponse {
  agents: { id: string; name: string; tagline: string }[];
  collections: { id: string; name: string }[];
  creators: { id: string; name: string; handle: string }[];
  listings: { id: string; name: string; priceEth: number }[];
}

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/* ── the dialog mounts fresh on every open: no reset effects needed ── */

function PaletteDialog() {
  const setOpen = useUi((s) => s.setPaletteOpen);
  const router = useRouter();
  const prefs = usePrefs();

  const [q, setQ] = useState("");
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  /* debounced global search — state only changes inside async callbacks */
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      if (cancelled) return;
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        if (!cancelled) setResults(res.ok ? await res.json() : null);
      } catch {
        if (!cancelled) setResults(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 160);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  const nav = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router, setOpen]
  );

  /* static commands — always available */
  const commands: PaletteItem[] = useMemo(() => {
    const items: PaletteItem[] = [
      { id: "nav-explore", group: "Navigate", label: "Explore Agents", icon: <Compass className="size-4" />, run: () => nav("/explore") },
      { id: "nav-market", group: "Navigate", label: "Sovereign Exchange", icon: <Repeat className="size-4" />, run: () => nav("/marketplace") },
      { id: "nav-metaverse", group: "Navigate", label: "Metaverse Network", icon: <Globe className="size-4" />, run: () => nav("/metaverse") },
      { id: "nav-studio", group: "Navigate", label: "Agent Studio", icon: <Wand2 className="size-4" />, run: () => nav("/studio") },
      { id: "nav-dashboard", group: "Navigate", label: "Dashboard", icon: <LayoutDashboard className="size-4" />, run: () => nav("/dashboard") },
      { id: "nav-create", group: "Navigate", label: "Forge an Agent", icon: <Sparkles className="size-4" />, run: () => nav("/create") },
      { id: "nav-scan", group: "Navigate", label: "Sovereign Scan", icon: <Radar className="size-4" />, run: () => nav("/scan") },
      { id: "nav-docs", group: "Navigate", label: "Documentation", icon: <FileText className="size-4" />, run: () => nav("/docs") },
      { id: "nav-compare", group: "Navigate", label: "Compare Agents", icon: <GitCompare className="size-4" />, run: () => nav("/compare") },
      { id: "nav-destinations", group: "Navigate", label: "Metaverse Destinations", icon: <Globe className="size-4" />, run: () => nav("/metaverse/destinations") },
      { id: "nav-deployments", group: "Navigate", label: "Deployments", icon: <BarChart3 className="size-4" />, run: () => nav("/metaverse/deployments") },
      { id: "nav-favorites", group: "Navigate", label: "My Favorites", icon: <Heart className="size-4" />, run: () => nav("/dashboard/favorites") },
      { id: "nav-arena", group: "Navigate", label: "The Arena", icon: <Sparkles className="size-4" />, run: () => nav("/arena") },
      { id: "nav-genesis", group: "Navigate", label: "Genesis Protocol", icon: <Sparkles className="size-4" />, run: () => nav("/genesis") },
      { id: "nav-networks", group: "Navigate", label: "Networks (multichain)", icon: <Globe className="size-4" />, run: () => nav("/networks") },
      { id: "nav-changelog", group: "Navigate", label: "Changelog & News", icon: <FileText className="size-4" />, run: () => nav("/changelog") },
      { id: "nav-watchlist", group: "Navigate", label: "Watchlist", icon: <BookOpen className="size-4" />, run: () => nav("/dashboard/watchlist") },
      {
        id: "act-theme",
        group: "Actions",
        label: `Theme: switch to ${prefs.theme === "light" ? "dark" : "light"}`,
        icon: <Moon className="size-4" />,
        run: () => prefs.setTheme(prefs.theme === "light" ? "dark" : "light"),
      },
      {
        id: "act-contrast",
        group: "Actions",
        label: `High contrast: ${prefs.highContrast ? "off" : "on"}`,
        icon: <BarChart3 className="size-4" />,
        run: () => prefs.setHighContrast(!prefs.highContrast),
      },
    ];
    return items;
  }, [nav, prefs]);

  /* dynamic results */
  const dynamic: PaletteItem[] = useMemo(() => {
    if (!results) return [];
    const out: PaletteItem[] = [];
    for (const a of results.agents) out.push({ id: `ag-${a.id}`, group: "Agents", label: a.name, hint: a.tagline, icon: <Sparkles className="size-4" />, run: () => nav(`/agents/${a.id}`) });
    for (const c of results.collections) out.push({ id: `cl-${c.id}`, group: "Collections", label: c.name, icon: <Globe className="size-4" />, run: () => nav(`/collections/${c.id}`) });
    for (const c of results.creators) out.push({ id: `cr-${c.id}`, group: "Creators", label: c.name, hint: `@${c.handle}`, icon: <Compass className="size-4" />, run: () => nav(`/creators/${c.id}`) });
    for (const l of results.listings) out.push({ id: `ls-${l.id}`, group: "Exchange Listings", label: l.name, hint: `${l.priceEth} ETH`, icon: <Repeat className="size-4" />, run: () => nav(`/marketplace/${l.id}`) });
    return out;
  }, [results, nav]);

  /* fuzzy filter static commands by query */
  const filteredCommands = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return commands.slice(0, 10);
    return commands.filter((c) => c.label.toLowerCase().includes(query) || c.group.toLowerCase().includes(query));
  }, [q, commands]);

  const items = useMemo(() => [...dynamic, ...filteredCommands], [dynamic, filteredCommands]);

  /* recents when idle */
  const recents = useMemo(() => {
    if (q.trim().length >= 2 || !prefs.recentSearches.length) return [];
    return prefs.recentSearches.map((s, i) => ({
      id: `rs-${i}`,
      group: "Recent searches",
      label: s,
      icon: <Search className="size-4" />,
      run: () => setQ(s),
    }));
  }, [q, prefs.recentSearches]);

  const allItems = useMemo(
    () => (recents.length ? [...recents, ...filteredCommands] : items),
    [recents, filteredCommands, items]
  );

  /* keyboard control */
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(allItems.length - 1, c + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const item = allItems[cursor];
      if (item) {
        if (q.trim().length >= 2) prefs.pushSearch(q.trim());
        item.run();
      }
    }
  };

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${cursor}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  /* group headers for rendering */
  const groups = useMemo(() => {
    const map = new Map<string, (PaletteItem & { _idx: number })[]>();
    allItems.forEach((item, i) => {
      const withIdx = { ...item, _idx: i } as PaletteItem & { _idx: number };
      const arr = map.get(item.group) ?? [];
      arr.push(withIdx);
      map.set(item.group, arr);
    });
    return [...map.entries()];
  }, [allItems]);

  return (
    <motion.div
      className="fixed inset-0 z-[130] flex items-start justify-center px-4 pt-[12vh]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="absolute inset-0 bg-void/80 backdrop-blur-md" onClick={() => setOpen(false)} aria-hidden="true" />
      <motion.div
        initial={{ opacity: 0, y: -14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -10, scale: 0.98 }}
        transition={{ type: "spring", stiffness: 380, damping: 30 }}
        className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-panel to-obsidian shadow-[0_50px_140px_-30px_rgba(0,0,0,0.9)]"
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
        {/* input */}
        <div className="flex items-center gap-3 border-b border-line px-5 py-4">
          <Search className="size-4 shrink-0 text-faint" aria-hidden="true" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search agents, listings, creators, pages…"
            aria-label="Search the platform"
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-list"
            aria-activedescendant={allItems[cursor] ? `palette-opt-${allItems[cursor].id}` : undefined}
            className="w-full bg-transparent text-[15px] text-ink placeholder:text-faint focus:outline-none"
          />
          {loading && <span className="size-4 animate-spin rounded-full border-2 border-line border-t-accent" aria-label="Searching" />}
          <kbd className="hidden shrink-0 rounded-md border border-line bg-raised/60 px-1.5 py-0.5 font-mono text-[10px] text-faint sm:block">ESC</kbd>
        </div>
        {/* results */}
        <div
          ref={listRef}
          id="palette-list"
          role="listbox"
          aria-label="Search results"
          className="max-h-[52vh] overflow-y-auto overscroll-contain p-2"
        >
          {allItems.length === 0 && (
            <p className="px-4 py-10 text-center text-sm text-faint">
              No results for “{q}”. Try an agent name, creator, or page.
            </p>
          )}
          {groups.map(([group, groupItems]) => (
            <div key={group} className="mb-1.5">
              <div className="micro px-3 pb-1.5 pt-2">{group}</div>
              {groupItems.map((item) => {
                const idx = item._idx;
                const active = idx === cursor;
                return (
                  <button
                    key={item.id}
                    id={`palette-opt-${item.id}`}
                    role="option"
                    aria-selected={active}
                    data-idx={idx}
                    onMouseEnter={() => setCursor(idx)}
                    onClick={() => {
                      if (q.trim().length >= 2) prefs.pushSearch(q.trim());
                      item.run();
                    }}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                      active ? "bg-accent/10 text-ink" : "text-muted hover:bg-raised/50"
                    )}
                  >
                    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg border", active ? "border-accent/40 bg-accent/10 text-accent" : "border-line bg-raised/40 text-faint")}>
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{item.label}</span>
                      {item.hint && <span className="block truncate text-xs text-faint">{item.hint}</span>}
                    </span>
                    {active && <CornerDownLeft className="size-3.5 shrink-0 text-accent" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        {/* footer */}
        <div className="flex items-center justify-between border-t border-line px-5 py-2.5">
          <div className="flex items-center gap-3 font-mono text-[10px] text-faint">
            <span className="flex items-center gap-1"><kbd className="rounded border border-line bg-raised/50 px-1">↑↓</kbd> navigate</span>
            <span className="flex items-center gap-1"><kbd className="rounded border border-line bg-raised/50 px-1">↵</kbd> open</span>
          </div>
          <span className="flex items-center gap-1.5 font-mono text-[10px] text-faint">
            <Command className="size-3" aria-hidden="true" />{isMac ? "⌘K" : "Ctrl+K"}
          </span>
        </div>
      </motion.div>
    </motion.div>
  );
}

export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  return <AnimatePresence>{open && <PaletteDialog key="palette-dialog" />}</AnimatePresence>;
}

/** Navbar trigger button for the palette. */
export function PaletteTrigger({ className }: { className?: string }) {
  const setOpen = useUi((s) => s.setPaletteOpen);
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-label="Open command palette (search)"
      className={cn(
        "flex h-10 items-center gap-2 rounded-xl border border-line bg-raised/40 px-3 text-muted transition-all hover:border-accent/40 hover:text-ink",
        className
      )}
    >
      <Search className="size-4" aria-hidden="true" />
      <span className="hidden text-[13px] min-[1536px]:inline">Search…</span>
      <kbd className="hidden rounded-md border border-line bg-raised/60 px-1.5 py-0.5 font-mono text-[10px] text-faint min-[1536px]:block">
        {isMac ? "⌘K" : "Ctrl K"}
      </kbd>
    </button>
  );
}
