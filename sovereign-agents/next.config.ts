import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy (OWASP Secure Headers / MDN best practice).
 * - Dev (preview) needs 'unsafe-eval' + ws: for Turbopack HMR.
 * - Dev frame-ancestors is fully open so the sandbox preview gateway can
 *   always embed the app regardless of its parent origin; production keeps
 *   a strict allowlist.
 */
// Wallet connector SDKs (only loaded when the Connect modal opens) talk to their own services:
//  - MetaMask Connect EVM: relay websocket + analytics + mobile deeplink forwarder
//  - Coinbase Wallet / Base Account: keys popup, RPC, bundler/paymaster and analytics hosts
//  - WalletConnect / Reown AppKit: relay websocket, explorer, modal assets, secure-site frame
// Origins match the SDK sources in node_modules and Reown's published CSP guide
// (https://docs.reown.com/advanced/security/content-security-policy).
const WALLET_CONNECT_SRC = [
  "https://mm-sdk-relay.api.cx.metamask.io",
  "wss://mm-sdk-relay.api.cx.metamask.io",
  "https://mm-sdk-analytics.api.cx.metamask.io",
  "https://fwd.metamask.io",
  "https://metamask.app.link",
  "https://keys.coinbase.com",
  "https://rpc.wallet.coinbase.com",
  "https://chain-proxy.wallet.coinbase.com",
  "https://cca-lite.coinbase.com",
  "https://as.coinbase.com",
  "https://api.web3modal.com",
  "https://api.web3modal.org",
  "https://rpc.walletconnect.com",
  "https://rpc.walletconnect.org",
  "https://relay.walletconnect.com",
  "https://relay.walletconnect.org",
  "wss://relay.walletconnect.com",
  "wss://relay.walletconnect.org",
  "https://pulse.walletconnect.com",
  "https://pulse.walletconnect.org",
  "https://echo.walletconnect.com",
  "https://echo.walletconnect.org",
  "https://verify.walletconnect.com",
  "https://verify.walletconnect.org",
  "https://secure.walletconnect.com",
  "https://secure.walletconnect.org",
  "https://secure-mobile.walletconnect.com",
  "https://secure-mobile.walletconnect.org",
  "https://keys.walletconnect.com",
  "https://keys.walletconnect.org",
  "https://notify.walletconnect.com",
  "https://notify.walletconnect.org",
  "https://push.walletconnect.com",
  "https://push.walletconnect.org",
  "https://www.walletlink.org",
  "wss://www.walletlink.org",
].join(" ");

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://walletconnect.org https://walletconnect.com https://secure.walletconnect.com https://secure.walletconnect.org https://tokens-data.1inch.io https://tokens.1inch.io https://ipfs.io https://cdn.zerion.io https://api.web3modal.org https://api.web3modal.com",
  "font-src 'self' data: https://fonts.reown.com",
  `connect-src 'self' blob:${isDev ? " ws: wss:" : ""} ${WALLET_CONNECT_SRC}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-src 'self' https://verify.walletconnect.com https://verify.walletconnect.org https://secure.walletconnect.com https://secure.walletconnect.org",
  "manifest-src 'self'",
  "media-src 'self' blob:",
  isDev ? "frame-ancestors *" : "frame-ancestors 'self'",
].join("; ");

const cspProd = [csp, "upgrade-insecure-requests"].join("; ");

/**
 * OWASP Secure Headers Project baseline.
 * X-Frame-Options is enforced in production only so the dev preview
 * gateway can embed the app during development (CSP frame-ancestors
 * already restricts framing in both modes).
 */
const securityHeaders = [
  { key: "Content-Security-Policy", value: isDev ? csp : cspProd },
  // HSTS only makes sense on the real HTTPS origin (production). Sending it
  // from a throwaway sandbox preview domain would pin that domain pointlessly.
  ...(isDev
    ? []
    : [
        {
          key: "Strict-Transport-Security",
          value: "max-age=63072000; includeSubDomains; preload",
        },
      ]),
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: [
      "camera=()",
      "microphone=()",
      "geolocation=()",
      "payment=()",
      "usb=()",
      "magnetometer=()",
      "gyroscope=()",
      "accelerometer=()",
      "interest-cohort=()",
    ].join(", "),
  },
  // Wallet popups (Coinbase Wallet / Base Account keys.coinbase.com, WalletConnect
  // secure site) need the opener reference to survive; the SDKs reject
  // `same-origin`. Reown's CSP guide recommends `same-origin-allow-popups`.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  ...(isDev ? [] : [{ key: "X-Frame-Options", value: "SAMEORIGIN" }]),
];

const nextConfig: NextConfig = {
  // NOTE: cacheComponents/partialPrefetching are intentionally disabled —
  // the live data layer (in-memory db + force-dynamic API routes) is
  // incompatible with them.
  //
  // Next.js 16 blocks cross-origin access to dev resources (HMR, live
  // reload) by default. The sandbox preview gateway serves the app under
  // its own domain, so those origins must be allowlisted for hot reload
  // to work — otherwise the preview shows stale/frozen content.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  devIndicators: false,
  // NOTE: cacheComponents/partialPrefetching are intentionally disabled —
  // the live data layer (in-memory db + force-dynamic API routes) is
  // incompatible with them.
  poweredByHeader: false,
  reactStrictMode: true,
  compress: true,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // NOTE: /_next/static/* already gets `public, max-age=31536000, immutable`
      // from Next.js in production; setting it manually triggers a build warning.
      {
        // Never cache API responses (they are live data)
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
      // Static brand marks (the UI renders them inline from
      // src/components/ui/brand-logos.tsx; these files stay for external
      // consumers of /api/networks and /api/chain).
      {
        source: "/logos/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
      {
        source: "/wallets/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
