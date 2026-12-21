// Reads the About content for the PUBLIC /about page. Never throws: if the
// database is not configured, unreachable, slow, empty, or holds a row that
// no longer validates, it returns the static content in content/about.ts.
//
// Caching: the database read is wrapped in unstable_cache with the "about" tag,
// so the page stays static and only re-reads Postgres after the admin save and
// restore actions call updateTag(ABOUT_CACHE_TAG). Database errors are thrown
// *inside* the cached function, so an outage is never cached: the fallback is
// used for that render only.
import "server-only";
import { unstable_cache } from "next/cache";
import { aboutChapters as fallbackChapters } from "@/content/about";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { parseAboutContent } from "@/lib/about/schema";
import type { AboutChapter } from "@/lib/types";
import { describeError } from "@/lib/log";

export const ABOUT_CACHE_TAG = "about";

/** Give up on the database after this long and render the fallback. Generous
 *  on purpose: Neon's free tier cold-starts after being idle, and /about
 *  normally regenerates in the background (ISR), so visitors are served the
 *  cached page meanwhile and never wait for this. A short timeout during a
 *  cold start would cache the content/about.ts fallback for up to an hour. */
const DB_TIMEOUT_MS = 10_000;

export type AboutSource = "database" | "fallback";

/** The row the public page shows: the one with the latest activatedAt. */
export async function findCurrentAboutRow() {
  return getDb().aboutVersion.findFirst({
    where: { activatedAt: { not: null } },
    orderBy: [{ activatedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  });
}

// Cache key carries a version: unstable_cache entries survive deployments on
// Vercel, so bump "v1" if the stored shape ever changes.
const readCurrentAboutCached = unstable_cache(
  async (): Promise<AboutChapter[] | null> => {
    const row = await findCurrentAboutRow(); // throws on DB error: not cached
    if (!row) return null; // no rows yet: cached until the first save
    const parsed = parseAboutContent(row.content);
    if (!parsed.success) {
      console.error(
        `[about] Stored AboutVersion ${row.id} failed validation; using content/about.ts.`,
      );
      return null;
    }
    return parsed.chapters;
  },
  ["about-current", "v1"],
  { tags: [ABOUT_CACHE_TAG] },
);

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function getPublicAbout(): Promise<{
  chapters: AboutChapter[];
  source: AboutSource;
}> {
  if (!isDatabaseConfigured()) {
    return { chapters: fallbackChapters, source: "fallback" };
  }
  try {
    const chapters = await withTimeout(readCurrentAboutCached(), DB_TIMEOUT_MS);
    return chapters
      ? { chapters, source: "database" }
      : { chapters: fallbackChapters, source: "fallback" };
  } catch (error) {
    console.error("[about] Database read failed; using content/about.ts.", describeError(error));
    return { chapters: fallbackChapters, source: "fallback" };
  }
}
