// Server-side access to the private Vercel Blob store that holds CV PDFs.
// The only module that talks to Blob. Blob URLs never leave the server: every
// read goes through /cv.pdf (public, live version only) or the admin preview
// route.
//
// Authentication: BLOB_READ_WRITE_TOKEN (the store's read-write token). Client
// uploads need it anyway, to sign upload tokens in handleUpload().
//
// On Node 26, Blob's fetch may use HTTP/2, where statusText is empty; this
// code only looks at status codes, through the SDK's results.
import "server-only";
import { createHash } from "node:crypto";
import { del, get } from "@vercel/blob";
import { describeError } from "@/lib/log";

export function isBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export type CvBlob = {
  stream: ReadableStream<Uint8Array>;
  size: number;
  contentType: string;
  etag: string;
};

/** Reads a private CV blob. Returns null if it does not exist.
 *  `fresh` bypasses Blob's CDN cache (use right after an upload). */
export async function readCvBlob(
  pathname: string,
  { fresh = false, signal }: { fresh?: boolean; signal?: AbortSignal } = {},
): Promise<CvBlob | null> {
  const result = await get(pathname, {
    access: "private",
    useCache: !fresh,
    abortSignal: signal,
  });
  if (!result || result.statusCode !== 200) return null;
  return {
    stream: result.stream,
    size: result.blob.size,
    contentType: result.blob.contentType,
    etag: result.blob.etag,
  };
}

/** Deletes a CV blob. Deletes are free in Blob's pricing. */
export async function deleteCvBlob(pathname: string): Promise<void> {
  await del(pathname);
}

/** Best-effort delete for cleanup paths: logs instead of throwing, so a failed
 *  cleanup never hides the original error from the admin. */
export async function deleteCvBlobQuietly(pathname: string): Promise<void> {
  try {
    await deleteCvBlob(pathname);
  } catch (error) {
    console.error(`[cv] Could not delete blob ${pathname}; it is now orphaned.`, describeError(error));
  }
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
