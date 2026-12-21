// The live CV: which CvVersion /cv.pdf serves, and the CDN cache tag for it.
import "server-only";
import { dangerouslyDeleteByTag } from "@vercel/functions";
import { getDb } from "@/lib/db";
import { describeError } from "@/lib/log";

/** Vercel CDN cache tag on every /cv.pdf response. */
export const CV_CDN_TAG = "cv";

/** The live version: the row with the latest activatedAt. */
export async function findLiveCvRow() {
  return getDb().cvVersion.findFirst({
    where: { activatedAt: { not: null } },
    orderBy: [{ activatedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  });
}

/** Purges /cv.pdf from Vercel's CDN so the next request fetches the new live
 *  version. Uses delete rather than invalidate, because invalidate would serve
 *  the old CV once more while revalidating. A no-op outside Vercel (local dev,
 *  where nothing is CDN-cached). A failed purge is logged, not thrown: the
 *  database change has already happened and is the source of truth. */
export async function purgeCvFromCdn(): Promise<void> {
  try {
    await dangerouslyDeleteByTag(CV_CDN_TAG);
  } catch (error) {
    console.error("[cv] CDN purge failed; /cv.pdf may serve the previous version until it expires.", describeError(error));
  }
}
