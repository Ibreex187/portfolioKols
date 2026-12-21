import type { NextConfig } from "next";

const NO_INDEX = { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" };

const nextConfig: NextConfig = {
  // /cv.pdf reads the committed fallback CV from disk when there is no live
  // version. Files in public/ aren't part of a function's bundle by default.
  outputFileTracingIncludes: {
    "/cv.pdf": ["./public/cv-fallback.pdf"],
  },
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
