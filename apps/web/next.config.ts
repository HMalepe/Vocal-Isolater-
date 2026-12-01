import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

// The browser uploads directly to the worker (see app/api/uploads/sign), so its origin must be allowed.
const workerOrigin = (() => {
  try {
    return process.env.MODAL_BASE_URL ? new URL(process.env.MODAL_BASE_URL).origin : "";
  } catch {
    return "";
  }
})();

// Same-origin app: all audio/peaks/API calls go through our own routes, so the CSP can be tight.
// Next.js needs inline scripts/styles for hydration; dev additionally needs eval for HMR.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  `connect-src 'self'${workerOrigin ? ` ${workerOrigin}` : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...(isProd ? [{ key: "Content-Security-Policy", value: csp }] : []),
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
