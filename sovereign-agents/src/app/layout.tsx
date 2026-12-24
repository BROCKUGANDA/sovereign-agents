import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./theme.css";
import { Providers } from "@/components/providers";
import { Background } from "@/components/layout/background";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://agents.aiazimara.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Sovereign Agents — Agent NFT Infrastructure & Open Metaverse Marketplace",
    template: "%s · Sovereign Agents",
  },
  description:
    "Create, mint, customize, trade, license and deploy AI agent NFTs across interoperable open metaverse environments. Every agent has an identity. Every identity is sovereign.",
  applicationName: "Sovereign Agents",
  keywords: [
    "AI agents", "agent NFT", "metaverse", "digital identity", "NFT marketplace",
    "agent licensing", "ERC-721", "ERC-1155", "ERC-2981", "sovereign identity",
  ],
  authors: [{ name: "Sovereign Agents" }],
  openGraph: {
    type: "website",
    siteName: "Sovereign Agents",
    title: "Sovereign Agents — Agent NFT Infrastructure",
    description:
      "Create, mint, customize, trade, license and deploy AI agent NFTs across interoperable open metaverse environments.",
    url: SITE_URL,
    images: [
      {
        url: "https://aiazimara.com/og/portfolio/sovereign-agents.jpg",
        secureUrl: "https://aiazimara.com/og/portfolio/sovereign-agents.jpg",
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "Sovereign Agents — Agent NFT Infrastructure & Open Metaverse Marketplace | AI AZIMARA",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: [
      {
        url: "https://aiazimara.com/og/portfolio/sovereign-agents.jpg",
        alt: "Sovereign Agents — Agent NFT Infrastructure & Open Metaverse Marketplace | AI AZIMARA",
      },
    ],
    title: "Sovereign Agents — Agent NFT Infrastructure",
    description:
      "Create, mint, customize, trade, license and deploy AI agent NFTs across the open metaverse.",
  },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#030409" },
    { media: "(prefers-color-scheme: light)", color: "#f2f4fa" },
  ],
};

/** Apply the persisted theme before first paint (no flash of wrong theme). */
const themeInit = `(function(){try{var s=JSON.parse(localStorage.getItem("sovereign-prefs")||"{}");var t=(s.state&&s.state.theme)||"dark";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: light)").matches===false);document.documentElement.classList.toggle("light",!d);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){document.documentElement.classList.add("dark");}})();`;

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Sovereign Agents",
  url: SITE_URL,
  description:
    "Interoperable agent NFT infrastructure and open metaverse marketplace.",
  potentialAction: {
    "@type": "SearchAction",
    target: `${SITE_URL}/explore?q={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-screen bg-void text-ink antialiased">
        <Providers>
          <Background />
          <Suspense fallback={null}>
            <Navbar />
          </Suspense>
          <main id="main-content" tabIndex={-1} className="relative outline-none">
            {children}
          </main>
          <div className="pb-tabbar">
            <Footer />
          </div>
          <MobileTabBar />
        </Providers>
      </body>
    </html>
  );
}
