"use client";

import { Accessibility } from "lucide-react";
import { MicroLabel } from "@/components/ui/badge";
import { Field, Select, Toggle } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { usePrefs, type FontScale, type MotionPref } from "@/stores/prefs";
import { cn } from "@/lib/utils";

/* ── accessibility preferences ────────────────────────────
   Bound to usePrefs() — theme, text scale, contrast and
   motion. Applied instantly platform-wide by the providers. */

const FONT_OPTIONS: { id: FontScale; label: string; scale: string }[] = [
  { id: "normal", label: "Normal", scale: "100%" },
  { id: "large", label: "Large", scale: "115%" },
  { id: "xlarge", label: "Extra large", scale: "130%" },
];

export function A11yPanel() {
  const fontScale = usePrefs((s) => s.fontScale);
  const setFontScale = usePrefs((s) => s.setFontScale);
  const highContrast = usePrefs((s) => s.highContrast);
  const setHighContrast = usePrefs((s) => s.setHighContrast);
  const motion = usePrefs((s) => s.motion);
  const setMotion = usePrefs((s) => s.setMotion);

  const activeScale = FONT_OPTIONS.find((o) => o.id === fontScale)?.scale ?? "100%";

  return (
    <Panel className="space-y-6 p-6">
      {/* theme */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <MicroLabel bright>Color theme</MicroLabel>
          <p className="mt-1 text-xs text-muted">Dark, light — or follow your system setting.</p>
        </div>
        <ThemeToggle />
      </div>

      {/* text size */}
      <div className="space-y-2.5">
        <MicroLabel bright>Text size</MicroLabel>
        <div role="radiogroup" aria-label="Text size" className="flex gap-2">
          {FONT_OPTIONS.map((o) => {
            const active = fontScale === o.id;
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setFontScale(o.id)}
                className={cn(
                  "touch-target flex-1 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "border-accent/60 bg-accent/15 text-accent"
                    : "border-line bg-raised/50 text-muted hover:text-ink"
                )}
              >
                {o.label}
                <span className="mt-0.5 block font-mono text-[10px] text-faint">{o.scale}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-faint">Scales the entire interface — currently {activeScale}.</p>
      </div>

      {/* contrast */}
      <Toggle
        label="High contrast"
        description="Stronger borders and text contrast for low-vision readability."
        checked={highContrast}
        onChange={setHighContrast}
      />

      {/* motion */}
      <Field label="Motion" hint="reduced honors prefers-reduced-motion">
        <Select value={motion} onChange={(e) => setMotion(e.target.value as MotionPref)} aria-label="Motion preference">
          <option value="system">Follow system</option>
          <option value="reduced">Reduced</option>
          <option value="full">Full</option>
        </Select>
      </Field>

      <p className="flex items-start gap-2 border-t border-line pt-4 text-[11px] leading-relaxed text-faint">
        <Accessibility className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        WCAG 2.1 AA — these preferences persist locally and apply instantly across the platform.
      </p>
    </Panel>
  );
}
