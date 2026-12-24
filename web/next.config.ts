import type { NextConfig } from "next";

/**
 * Security headers for every response. A full script CSP isn't set yet: Clerk and Razorpay
 * Checkout load their own scripts and frames, so a strict policy needs testing against both
 * (tracked in docs/upgrade/SECURITY_REMEDIATION_V2_1.md). frame-ancestors stops clickjacking now.
 */
const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { "/*": ["./public/art/receipt-afterglow.jpg"] },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "getkalki.xyz" }],
        destination: "https://www.getkalki.xyz/:path*",
        statusCode: 301,
      },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      ...["hi", "es", "de", "fr", "ja", "nl"].map(locale => ({
        source: "/" + locale + "/:path*",
        headers: [{ key: "Content-Language", value: locale }],
      })),
      ...["/desktop/:path*", "/account/:path*", "/sign-in/:path*", "/sign-up/:path*", "/upgrade", "/unsubscribe"].map(source => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      ...["/admin/:path*", "/api/admin/:path*"].map(source => ({
        source,
        headers: [
          { key: "Cache-Control", value: "private, no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      })),
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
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
