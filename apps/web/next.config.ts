import path from "node:path";
import type { NextConfig } from "next";

const apiProxyOrigin = process.env.API_PROXY_ORIGIN ?? "http://127.0.0.1:3000";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  poweredByHeader: false,
  reactStrictMode: true,
  outputFileTracingRoot: path.resolve(process.cwd(), "../.."),
  transpilePackages: ["@mock-interview/contracts"],
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiProxyOrigin}/api/:path*` }];
  },
};

export default nextConfig;
