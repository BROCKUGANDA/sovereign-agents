"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { getWagmiConfig } from "@/lib/chain/wagmi";
import { ToastProvider } from "@/components/ui/toast";
import { TransactionFlow, useTxRunner, type TxRequest } from "@/components/wallet/tx-flow";
import { useWallet } from "@/stores/wallet";
import { usePrefs, type ThemeMode } from "@/stores/prefs";
import { useUi } from "@/stores/ui";
import { CommandPalette } from "@/components/global/command-palette";
import { ShortcutsOverlay } from "@/components/global/keyboard-shortcuts";
import { CookieConsent } from "@/components/global/cookie-consent";
import { BackToTop } from "@/components/global/back-to-top";
import { RouteProgress } from "@/components/global/route-progress";
import { OfflineBanner } from "@/components/global/offline-banner";
import { usePrices } from "@/stores/prices";
import { useNetworks } from "@/lib/networks-client";

const TxCtx = createContext<{ runTx: (req: TxRequest) => void }>({ runTx: () => {} });
export const useTx = () => useContext(TxCtx);

function resolveTheme(mode: ThemeMode): "dark" | "light" {
  if (mode !== "system") return mode;
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

/** vim-style `g` prefix navigation */
const GOTO: Record<string, string> = {
  h: "/",
  e: "/explore",
  m: "/marketplace",
  s: "/studio",
  d: "/dashboard",
  c: "/create",
  x: "/scan",
  o: "/docs",
};

function InnerProviders({ children }: { children: ReactNode }) {
  const { request, setRequest, runTx } = useTxRunner();

  useEffect(() => {
    // Rehydrate persisted stores AFTER first client render so SSR HTML matches.
    useWallet.persist.rehydrate();
    usePrefs.persist.rehydrate();
    // Live USD quotes (CoinGecko via /api/prices) — not hard-coded anywhere.
    void usePrices.getState().load();
    // Live network directory (Alchemy RPC status + deployments).
    void useNetworks.getState().load();
  }, []);

  /* ── theme + WCAG preference application ── */
  const theme = usePrefs((s) => s.theme);
  const fontScale = usePrefs((s) => s.fontScale);
  const highContrast = usePrefs((s) => s.highContrast);
  const motion = usePrefs((s) => s.motion);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const resolved = resolveTheme(theme);
      root.classList.toggle("dark", resolved === "dark");
      root.classList.toggle("light", resolved === "light");
      root.style.colorScheme = resolved;
    };
    apply();
    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.font = fontScale;
    root.dataset.contrast = highContrast ? "high" : "normal";
    root.dataset.motion = motion === "reduced" ? "reduced" : "full";
  }, [fontScale, highContrast, motion]);

  /* ── global keyboard shortcuts ── */
  const router = useRouter();
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const setShortcutsOpen = useUi((s) => s.setShortcutsOpen);
  const cycleTheme = usePrefs((s) => s.cycleTheme);

  useEffect(() => {
    let gotoArmed = false;
    let gotoTimer: ReturnType<typeof setTimeout> | undefined;

    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      /* ⌘K / Ctrl+K — command palette (works even while typing) */
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (typing) return;

      /* ? — shortcuts help */
      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      /* / — quick search */
      if (e.key === "/") {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      /* t — cycle theme */
      if (e.key === "t" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        cycleTheme();
        return;
      }
      /* g<key> — goto navigation */
      if (e.key === "g" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        gotoArmed = true;
        clearTimeout(gotoTimer);
        gotoTimer = setTimeout(() => (gotoArmed = false), 1200);
        return;
      }
      if (gotoArmed) {
        const dest = GOTO[e.key];
        gotoArmed = false;
        if (dest) {
          e.preventDefault();
          router.push(dest);
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => {
      window.removeEventListener("keydown", handler);
      clearTimeout(gotoTimer);
    };
  }, [router, setPaletteOpen, setShortcutsOpen, cycleTheme]);

  return (
    <ToastProvider>
      <TxCtx.Provider value={{ runTx }}>
        <RouteProgress />
        {children}
        <TransactionFlow request={request} setRequest={setRequest} />
        <CommandPalette />
        <ShortcutsOverlay />
        <CookieConsent />
        <BackToTop />
        <OfflineBanner />
      </TxCtx.Provider>
    </ToastProvider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );
  const [wagmiConfig] = useState(() => getWagmiConfig());

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <InnerProviders>{children}</InnerProviders>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
