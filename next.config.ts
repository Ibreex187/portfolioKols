import type { NextConfig } from "next";

const NO_INDEX = { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" };

const nextConfig: NextConfig = {
  async headers() {
    return [
      // Admin pages and Auth.js endpoints must never be indexed. The header
      // also covers redirects and non-HTML responses, which can't carry the
      // <meta name="robots"> tag set in app/admin/layout.tsx.
      { source: "/admin", headers: [NO_INDEX] },
      { source: "/admin/:path*", headers: [NO_INDEX] },
      { source: "/api/auth/:path*", headers: [NO_INDEX] },
    ];
  },
};

export default nextConfig;
