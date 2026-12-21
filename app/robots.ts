import type { MetadataRoute } from "next";
import { siteConfig } from "@/content/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    // The admin area and API routes are never meant for search engines.
    // Admin pages also send noindex (app/admin/layout.tsx, next.config.ts).
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] },
    sitemap: `${siteConfig.siteUrl}/sitemap.xml`,
  };
}
