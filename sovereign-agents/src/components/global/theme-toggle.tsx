"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { usePrefs, type ThemeMode } from "@/stores/prefs";
import { cn } from "@/lib/utils";

const MODES: { id: ThemeMode; icon: typeof Sun; label: string }[] = [
  { id: "dark", icon: Moon, label: "Dark theme" },
  { id: "light", icon: Sun, label: "Light theme" },
  { id: "system", icon: Monitor, label: "System theme" },
];

/** Segmented light / dark / system theme switcher. */
export function ThemeToggle({ compact }: { compact?: boolean }) {
  const theme = usePrefs((s) => s.theme);
  const setTheme = usePrefs((s) => s.setTheme);

  return (
    <div
      role="radiogroup"
      aria-label="Color theme"
      className="flex items-center gap-0.5 rounded-xl border border-line bg-raised/50 p-0.5"
    >
      {MODES.map(({ id, icon: Icon, label }) => {
        const active = theme === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => setTheme(id)}
            className={cn(
              "flex size-8 items-center justify-center rounded-lg transition-all",
              active ? "bg-accent/15 text-accent shadow-[0_0_14px_-4px_rgba(46,230,168,0.7)]" : "text-faint hover:text-ink"
            )}
          >
            <Icon className={compact ? "size-3.5" : "size-4"} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
