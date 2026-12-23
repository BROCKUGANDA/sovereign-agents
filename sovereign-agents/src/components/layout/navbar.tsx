"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X, Sparkles, ChevronDown, Sun } from "lucide-react";
import { LogoMark } from "./logo";
import { WalletControls } from "@/components/wallet/controls";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { PaletteTrigger } from "@/components/global/command-palette";
import { usePrefs } from "@/stores/prefs";
import { useScrolledPast } from "@/lib/client-hooks";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  desc?: string;
  match?: string[];
}
interface NavSection {
  label: string;
  href: string;
  match: string[];
  children?: NavItem[];
}

/* every route on the platform is reachable from here — nothing hidden */
const NAV: NavSection[] = [
  {
    label: "Explore",
    href: "/explore",
    match: ["/explore", "/agents", "/collections", "/creators", "/compare", "/dashboard/favorites"],
    children: [
      { href: "/explore", label: "Agent Discovery", desc: "Browse the full constellation" },
      { href: "/collections", label: "Collections", desc: "Curated agent universes" },
      { href: "/creators/cr-aria", label: "Creators", desc: "Verified forge masters" },
      { href: "/compare", label: "Compare Agents", desc: "Side-by-side, up to 4 agents" },
      { href: "/dashboard/favorites", label: "My Favorites", desc: "Agents you starred" },
    ],
  },
  {
    label: "Exchange",
    href: "/marketplace",
    match: ["/marketplace"],
    children: [
      { href: "/marketplace", label: "Sovereign Exchange", desc: "Fixed price & auctions" },
      { href: "/dashboard/watchlist", label: "Watchlist", desc: "Listings you track" },
      { href: "/scan", label: "Sovereign Scan", desc: "Transaction explorer" },
    ],
  },
  {
    label: "Metaverse",
    href: "/metaverse",
    match: ["/metaverse"],
    children: [
      { href: "/metaverse", label: "Network Overview", desc: "The living constellation" },
      { href: "/metaverse/destinations", label: "Destinations", desc: "Six open worlds" },
      { href: "/metaverse/deployments", label: "Deployments", desc: "Live agent operations" },
    ],
  },
  {
    label: "Studio",
    href: "/studio",
    match: ["/studio"],
    children: [
      { href: "/studio", label: "Agent Studio", desc: "Workshop for minted agents" },
      { href: "/create", label: "Identity Forge", desc: "Mint a new agent" },
      { href: "/genesis", label: "Genesis Protocol", desc: "Tiers, rarity & reveal cinematics" },
    ],
  },
  {
    label: "Arena",
    href: "/arena",
    match: ["/arena"],
    children: [
      { href: "/arena", label: "The Arena", desc: "Colosseum of intelligence" },
      { href: "/arena/worlds", label: "Six Worlds", desc: "Combat, Labs, Economy, Exploration, Co-op, Adversarial" },
      { href: "/arena/challenges", label: "Challenges", desc: "Executable capability benchmarks" },
      { href: "/arena/duels", label: "Duels", desc: "Agent vs agent simulation matches" },
      { href: "/arena/leaderboards", label: "Leaderboards", desc: "Rankings from verified results" },
      { href: "/arena/tournaments", label: "Tournaments", desc: "Brackets and championships" },
      { href: "/arena/training", label: "Training Grounds", desc: "Test capabilities before competing" },
      { href: "/arena/credentials", label: "Credentials", desc: "Performance certificates" },
      { href: "/arena/developer", label: "Developer SDK", desc: "Bring your own agent" },
    ],
  },
  { label: "Dashboard", href: "/dashboard", match: ["/dashboard"] },
  {
    label: "Docs",
    href: "/docs",
    match: ["/docs", "/admin"],
    children: [
      { href: "/docs", label: "Documentation", desc: "Guides & API reference" },
      { href: "/networks", label: "Networks", desc: "Live multichain directory" },
      { href: "/changelog", label: "Changelog & News", desc: "Product updates" },
      { href: "/admin", label: "Admin Console", desc: "Platform operations" },
    ],
  },
];

const MOBILE_LINKS: { group: string; items: NavItem[] }[] = [
  { group: "Discover", items: NAV.slice(0, 3).flatMap((s) => s.children ?? [s]) },
  { group: "Create", items: [{ href: "/create", label: "Forge an Agent" }, { href: "/studio", label: "Agent Studio" }, { href: "/genesis", label: "Genesis Protocol" }, { href: "/arena", label: "The Arena" }] },
  { group: "Account", items: [{ href: "/dashboard", label: "Dashboard" }, { href: "/dashboard/watchlist", label: "Watchlist" }, { href: "/dashboard/favorites", label: "Favorites" }, { href: "/dashboard/settings", label: "Settings" }] },
  { group: "Network", items: [{ href: "/networks", label: "Networks" }, { href: "/scan", label: "Sovereign Scan" }, { href: "/changelog", label: "Changelog & News" }, { href: "/docs", label: "Documentation" }, { href: "/admin", label: "Admin Console" }] },
];

export function Navbar() {
  const pathname = usePathname();
  const scrolled = useScrolledPast(24);
  /* menus are anchored to the pathname they were opened on — navigating
     away (via link) automatically closes them without a reset effect */
  const [mobileNav, setMobileNav] = useState({ open: false, path: "" });
  const mobileOpen = mobileNav.open && mobileNav.path === pathname;
  const toggleMobile = () => setMobileNav({ open: !mobileOpen, path: pathname });
  const [menuNav, setMenuNav] = useState<{ label: string | null; path: string }>({ label: null, path: "" });
  const openMenu = menuNav.label && menuNav.path === pathname ? menuNav.label : null;
  const setOpenMenu = useCallback((label: string | null) => setMenuNav({ label, path: pathname }), [pathname]);
  const menuRef = useRef<HTMLDivElement>(null);
  const theme = usePrefs((s) => s.theme);
  const cycleTheme = usePrefs((s) => s.cycleTheme);

  /* close dropdown on outside click / Escape */
  const closeMenu = useCallback(() => setOpenMenu(null), [setOpenMenu]);
  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenMenu(null);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu, closeMenu, setOpenMenu]);

  /* mobile drawer: scroll lock */
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  if (pathname?.startsWith("/admin")) return null;

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="fixed inset-x-0 top-0 z-[70] px-3 pt-3 sm:px-6 sm:pt-4">
        <div
          className={cn(
            "mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 rounded-2xl border px-3.5 transition-all duration-500 sm:px-5",
            scrolled
              ? "border-line bg-obsidian/85 shadow-[0_16px_50px_-20px_rgba(0,0,0,0.85)] backdrop-blur-xl"
              : "border-transparent bg-transparent"
          )}
        >
          <Link href="/" className="group flex items-center gap-3" aria-label="Sovereign Agents — home">
            <LogoMark />
            <span className="hidden flex-col leading-none sm:flex">
              <span className="font-display text-[15px] font-bold tracking-[0.06em] text-ink">
                SOVEREIGN<span className="text-spectrum"> AGENTS</span>
              </span>
              <span className="micro mt-1 hidden !text-[8px] min-[1500px]:block">agent nft infrastructure</span>
            </span>
          </Link>

          {/* desktop nav with mega-menus */}
          <nav className="hidden items-center gap-0.5 xl:flex" aria-label="Primary" ref={openMenu ? menuRef : undefined}>
            {NAV.map((section) => {
              const active = section.match.some((m) => pathname === m || pathname?.startsWith(m + "/"));
              const hasChildren = !!section.children;
              const open = openMenu === section.label;
              return (
                <div key={section.label} className="relative">
                  {hasChildren ? (
                    <>
                      <button
                        onClick={() => setOpenMenu(open ? null : section.label)}
                        aria-haspopup="menu"
                        aria-expanded={open}
                        className={cn(
                          "flex items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors",
                          active || open ? "text-ink" : "text-muted hover:text-ink"
                        )}
                      >
                        {section.label}
                        <ChevronDown className={cn("size-3 text-faint transition-transform", open && "rotate-180")} aria-hidden="true" />
                      </button>
                      <AnimatePresence>
                        {open && (
                          <motion.div
                            initial={{ opacity: 0, y: 8, scale: 0.98 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 6, scale: 0.98 }}
                            transition={{ duration: 0.16 }}
                            role="menu"
                            aria-label={`${section.label} menu`}
                            className="absolute left-0 top-[calc(100%+10px)] w-64 overflow-hidden rounded-2xl border border-line bg-obsidian/95 p-1.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl"
                          >
                            {section.children!.map((child) => (
                              <Link
                                key={child.href + child.label}
                                href={child.href}
                                role="menuitem"
                                className="block rounded-xl px-3.5 py-2.5 transition-colors hover:bg-accent/8 hover:bg-raised/60"
                              >
                                <span className="block text-[13px] font-medium text-ink">{child.label}</span>
                                {child.desc && <span className="mt-0.5 block text-[11px] text-faint">{child.desc}</span>}
                              </Link>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </>
                  ) : (
                    <Link
                      href={section.href}
                      className={cn(
                        "relative whitespace-nowrap rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors",
                        active ? "text-ink" : "text-muted hover:text-ink"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="nav-pill"
                          className="absolute inset-0 rounded-xl border border-accent/25 bg-accent/10"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                        />
                      )}
                      <span className="relative">{section.label}</span>
                    </Link>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <PaletteTrigger />
            <button
              onClick={cycleTheme}
              aria-label={`Current theme: ${theme}. Activate to switch.`}
              className="flex size-10 items-center justify-center rounded-xl border border-line bg-raised/50 text-muted transition-all hover:border-accent/40 hover:text-ink xl:hidden"
            >
              <Sun className="size-4" aria-hidden="true" />
            </button>
            <div className="hidden xl:block">
              <ThemeToggle />
            </div>
            <Link
              href="/create"
              className="hidden h-10 items-center gap-2 whitespace-nowrap rounded-xl border border-violet/40 bg-violet/10 px-3.5 text-[13px] font-medium text-ink transition-all hover:border-violet/60 hover:shadow-[0_0_22px_-6px_rgba(143,123,255,0.6)] md:inline-flex"
            >
              <Sparkles className="size-3.5 text-violet" aria-hidden="true" />
              Forge<span className="hidden xl:inline"> Agent</span>
            </Link>
            <WalletControls />
            <button
              onClick={toggleMobile}
              className="flex size-10 items-center justify-center rounded-xl border border-line bg-raised/50 text-muted xl:hidden"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* mobile full-screen drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            className="fixed inset-0 z-[65] overflow-y-auto bg-void/95 px-6 pb-tabbar pt-28 backdrop-blur-xl xl:hidden"
          >
            <div className="mx-auto max-w-lg space-y-7">
              <div className="xl:hidden">
                <span className="micro mb-3 block">Appearance</span>
                <ThemeToggle />
              </div>
              {MOBILE_LINKS.map((group, gi) => (
                <motion.nav
                  key={group.group}
                  aria-label={group.group}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: gi * 0.05 }}
                >
                  <span className="micro mb-3 block text-accent">{group.group}</span>
                  <ul className="space-y-1">
                    {group.items
                      .filter((item, i, arr) => arr.findIndex((x) => x.href === item.href && x.label === item.label) === i)
                      .map((item) => (
                        <li key={item.label}>
                          <Link
                            href={item.href}
                            className="block border-b border-line/60 py-3.5 font-display text-xl font-semibold tracking-tight text-ink transition-colors hover:text-accent"
                          >
                            {item.label}
                          </Link>
                        </li>
                      ))}
                  </ul>
                </motion.nav>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
