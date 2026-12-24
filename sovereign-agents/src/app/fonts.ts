import localFont from "next/font/local";

/**
 * Self-hosted variable fonts loaded through next/font/local:
 *  - preloaded automatically for the initial route
 *  - fallback metrics adjusted to eliminate web-font layout shift (CLS)
 *  - only latin subsets are bundled
 */
export const fontSans = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "100 900",
  style: "normal",
  display: "optional",
  adjustFontFallback: "Arial",
  fallback: ["system-ui", "sans-serif"],
});

export const fontDisplay = localFont({
  src: "./fonts/space-grotesk-latin-wght-normal.woff2",
  variable: "--font-space-grotesk",
  weight: "300 700",
  style: "normal",
  display: "optional",
  adjustFontFallback: "Arial",
  fallback: ["system-ui", "sans-serif"],
});

export const fontMono = localFont({
  src: "./fonts/jetbrains-mono-latin-wght-normal.woff2",
  variable: "--font-jetbrains-mono",
  weight: "100 800",
  style: "normal",
  display: "optional",
  adjustFontFallback: "Arial",
  fallback: ["ui-monospace", "monospace"],
});
