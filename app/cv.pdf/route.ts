// /cv.pdf: the stable public URL for my CV. Every "Download CV" link points
// here (siteConfig.cvPath).
//
// Serves the live CvVersion from the private Blob store, streamed through this
// function (the Blob URL is never exposed, and a streamed response isn't
// subject to Vercel's 4.5 MB function response limit). Falls back to the
// committed public/cv-fallback.pdf if the database or Blob isn't configured,
// fails, or there is no live version yet. It never returns an error page.
//
// Caching: the live CV is public content by design, so Vercel's CDN caches the
// response (Vercel-CDN-Cache-Control) under the "cv" tag. Downloads are served
// from the CDN and cost no Blob operation, and "Make live" purges the tag
// (lib/cv/live.ts). Browsers revalidate on each visit using the ETag (the
// file's SHA-256), so they never keep an old CV either.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { isDatabaseConfigured } from "@/lib/db";
import { CV_CDN_TAG, findLiveCvRow } from "@/lib/cv/live";
import { CV_CONTENT_TYPE, CV_DOWNLOAD_FILENAME } from "@/lib/cv/pdf";
import { isBlobConfigured, readCvBlob } from "@/lib/cv/storage";
import { describeError } from "@/lib/log";

// Never prerendered or cached by Next itself: caching happens at the CDN, from
// the headers below.
export const dynamic = "force-dynamic";

/** Bundled into this function by outputFileTracingIncludes in next.config.ts. */
const FALLBACK_FILE = path.join(process.cwd(), "public", "cv-fallback.pdf");

/** Generous: Neon may cold-start, and the CDN absorbs nearly all traffic. */
const DB_TIMEOUT_MS = 10_000;
const BLOB_TIMEOUT_MS = 10_000;

const ONE_YEAR = 60 * 60 * 24 * 365;

function pdfHeaders(cdnMaxAge: number, etag?: string): Headers {
  const headers = new Headers({
    "Content-Type": CV_CONTENT_TYPE,
    "Content-Disposition": `inline; filename="${CV_DOWNLOAD_FILENAME}"`,
    "X-Content-Type-Options": "nosniff",
    // Browsers: always revalidate (cheap 304 via ETag) so a new CV shows at once.
    "Cache-Control": "public, max-age=0, must-revalidate",
    // Vercel's CDN only: keep until purged by tag (or for cdnMaxAge).
    "Vercel-CDN-Cache-Control": `public, max-age=${cdnMaxAge}`,
    "Vercel-Cache-Tag": CV_CDN_TAG,
  });
  if (etag) headers.set("ETag", etag);
  return headers;
}

function withTimeout<T>(promise: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** The committed PDF. `healthy` = the fallback is expected (no live version or
 *  not configured), so it can be cached until purged. After an error it is
 *  cached for only a minute, so the CDN retries the live CV soon. */
async function serveFallback(request: Request, healthy: boolean): Promise<Response> {
  try {
    const bytes = await readFile(FALLBACK_FILE);
    return new Response(new Uint8Array(bytes), { headers: pdfHeaders(healthy ? ONE_YEAR : 60) });
  } catch (error) {
    // Last resort: the static file, served directly from public/.
    console.error("[cv.pdf] Could not read the bundled fallback PDF.", describeError(error));
    return Response.redirect(new URL("/cv-fallback.pdf", request.url), 307);
  }
}

export async function GET(request: Request): Promise<Response> {
  const fallback = (healthy: boolean) => serveFallback(request, healthy);
  if (!isDatabaseConfigured() || !isBlobConfigured()) return fallback(true);

  try {
    const row = await withTimeout(findLiveCvRow(), DB_TIMEOUT_MS, "Live CV lookup");
    if (!row) return fallback(true);

    const etag = `"${row.sha256}"`;
    if (request.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: pdfHeaders(ONE_YEAR, etag) });
    }

    const controller = new AbortController();
    const blob = await withTimeout(
      readCvBlob(row.blobPathname, { signal: controller.signal }),
      BLOB_TIMEOUT_MS,
      "CV blob read",
    ).catch((error: unknown) => {
      controller.abort();
      throw error;
    });
    if (!blob) {
      console.error(`[cv.pdf] Live version ${row.id} has no blob (${row.blobPathname}); serving fallback.`);
      return fallback(false);
    }

    const headers = pdfHeaders(ONE_YEAR, etag);
    headers.set("Content-Length", String(blob.size));
    return new Response(blob.stream, { headers });
  } catch (error) {
    console.error("[cv.pdf] Serving the live CV failed; serving fallback.", describeError(error));
    return fallback(false);
  }
}
