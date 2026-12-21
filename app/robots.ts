import type { MetadataRoute } from "next";
import { siteConfig } from "@/content/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    // /admin is deliberately NOT disallowed: crawlers must be able to fetch it
    // to see its noindex (meta tag in app/admin/layout.tsx, X-Robots-Tag header
    // in next.config.ts), and listing it here would advertise the path.
    rules: { userAgent: "*", allow: "/", disallow: ["/api/"] },
    sitemap: `${siteConfig.siteUrl}/sitemap.xml`,
  };
}
