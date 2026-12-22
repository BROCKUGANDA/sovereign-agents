import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

/**
 * Content-Security-Policy (OWASP Secure Headers / MDN best practice).
 * - Dev (preview) needs 'unsafe-eval' + ws: for Turbopack HMR.
 * - Dev frame-ancestors is fully open so the sandbox preview gateway can
 *   always embed the app regardless of its parent origin; production keeps
 *   a strict allowlist.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' blob:${isDev ? " ws: wss:" : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-src 'self'",
  "manifest-src 'self'",
  "media-src 'self' blob:",
  isDev ? "frame-ancestors *" : "frame-ancestors 'self' https://*.space-z.ai https://*.z.ai",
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
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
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
  allowedDevOrigins: [
    "127.0.0.1",
    "localhost",
    "space-z.ai",
    "**.space-z.ai",
    "z.ai",
    "**.z.ai",
  ],
  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
  compress: true,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Immutable hashed static assets — cache hard in PRODUCTION only.
      // In dev this header poisons the browser cache with Turbopack HMR
      // chunks and breaks live-reload (Next.js warns about exactly this),
      // which made the preview show stale or broken content.
      ...(isDev
        ? []
        : [
            {
              source: "/_next/static/:path*",
              headers: [
                { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
              ],
            },
          ]),
      {
        // Never cache API responses (they are live data)
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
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
