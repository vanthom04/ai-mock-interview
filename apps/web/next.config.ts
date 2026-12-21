import path from "node:path";
import type { NextConfig } from "next";

const apiProxyOrigin = process.env.API_PROXY_ORIGIN ?? "http://127.0.0.1:3000";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  poweredByHeader: false,
  reactStrictMode: true,
  logging: { incomingRequests: false },
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
  transpilePackages: ["@mock-interview/contracts"],
  async headers() {
    return ["/reset-password", "/auth/callback", "/api/auth/:path*"].map((source) => ({ source,
      headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "no-store" }],
    }));
  },
  async rewrites() {
    // Resolve Next's dynamic /api/auth/[...path] handler before proxying business API routes.
    return { fallback: [{ source: "/api/:path*", destination: `${apiProxyOrigin}/api/:path*` }] };
  },
};

export default nextConfig;
