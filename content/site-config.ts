import type { SiteConfig } from "@/lib/types";

/**
 * Absolute base URL for metadata, OG images, sitemap and robots.
 *
 * 1. NEXT_PUBLIC_SITE_URL: set this in Vercel (Production) to the canonical domain.
 * 2. Vercel's own production domain, which Vercel sets on every deployment,
 *    so a missing variable can never leak localhost into a live build.
 * 3. localhost: only reached off Vercel, i.e. local dev and local builds.
 *
 * `||` (not `??`) so a variable that is present but empty falls through
 * instead of producing an invalid URL.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, "");

  const vercelProduction =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
  if (vercelProduction) return `https://${vercelProduction}`;

  return "http://localhost:3000";
}

export const siteConfig: SiteConfig = {
  name: "Yusuf Ibrahim Kolade",
  shortName: "Kols",
  headline: "Software Engineer",
  tagline:
    "I build full-stack web apps and LLM-powered tools, and I check that they actually work.",
  location: "Middlesbrough, UK",
  locationNote:
    "Open to software engineering and AI internships in the UK for summer 2027, and part-time roles alongside my studies.",
  email: "ibrahim018.yi18@gmail.com",
  github: "https://github.com/Ibreex187",
  linkedin: "https://www.linkedin.com/in/yusuf-ibrahim-45a328336",
  cvPath: "/cv.pdf",
  siteUrl: resolveSiteUrl(),
  // TODO: fill in a right-to-work statement (e.g. "I have the right to work in the UK.").
  // Left empty deliberately — never guess this.
  rightToWork: "",
};
