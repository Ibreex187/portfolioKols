"use server";
// Server actions for /admin/cv. Each starts with requireAdmin(), then the admin
// rate limit (fails closed).
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import { deleteCvVersionRow, makeCvVersionLive, withCvPathnameLock } from "@/lib/admin/cv";
import { purgeCvFromCdn } from "@/lib/cv/live";
import {
  CV_CONTENT_TYPE,
  CV_MAX_BYTES,
  PDF_CHECK_MESSAGES,
  checkCvBytes,
  cleanOriginalName,
  isValidCvPathname,
  readStreamWithLimit,
} from "@/lib/cv/pdf";
import { deleteCvBlob, deleteCvBlobQuietly, readCvBlob, sha256Hex } from "@/lib/cv/storage";
import { checkAdminRateLimit } from "@/lib/rate-limit";
import { describeError } from "@/lib/log";

export type CvActionState = { status: "idle" | "success" | "error"; message?: string };

const RATE_LIMITED = "Too many changes in a short time. Wait a few minutes and try again.";
const RATE_LIMIT_UNAVAILABLE =
  "The rate-limit check is unavailable, so nothing was changed. Try again shortly.";
const ID_PATTERN = /^[a-z0-9]{1,40}$/;

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/London",
});

async function rateLimit(githubId: number): Promise<string | null> {
  const limit = await checkAdminRateLimit("cv", githubId);
  if (limit.allowed) return null;
  return limit.source === "unavailable" ? RATE_LIMIT_UNAVAILABLE : RATE_LIMITED;
}

/**
 * Called by the uploader right after the browser has uploaded a file to Blob.
 * The file is untrusted until this passes. It reads the stored bytes
 * server-side, checks the content type, size and %PDF- header, hashes them and
 * rejects duplicates, then records a new (not yet live) version.
 *
 * THE DELETE RULE: a blob is deleted only when the database has positively
 * confirmed that its pathname is NOT a recorded version. A failed or rate-
 * limited call (a retry, a double click, a forged pathname) must never be
 * able to delete a recorded CV, least of all the live one. So:
 *  1. Everything runs under a per-pathname advisory lock
 *     (withCvPathnameLock), so no other call can record this pathname
 *     meanwhile.
 *  2. The pathname lookup comes first, before the rate limit or any check.
 *     If the pathname is recorded, or the lookup fails, return an error and
 *     delete nothing. An orphaned upload is acceptable; a lost CV is not.
 *  3. Just before any delete, the lookup is repeated on the same transaction.
 *     Only a successful "no row" answer allows the delete; that answer also
 *     proves the lock is still held. If the re-check fails, nothing is deleted.
 */
export async function registerCvUpload(input: {
  pathname: string;
  originalName: string;
}): Promise<CvActionState> {
  await requireAdmin();

  // Only ever act on our own cv/… pathnames: never touch anything else.
  const pathname = input?.pathname;
  if (!isValidCvPathname(pathname)) return { status: "error", message: "Unknown upload." };

  let result: CvActionState;
  try {
    result = await withCvPathnameLock(pathname, async (tx, admin) => {
      // (2) Lookup first. A recorded pathname is never deleted.
      const recorded = await tx.cvVersion.findUnique({ where: { blobPathname: pathname }, select: { id: true } });
      if (recorded) return { status: "error", message: "This upload is already recorded." };

      // (3) Re-confirm on this transaction immediately before deleting.
      const reject = async (message: string): Promise<CvActionState> => {
        const stillUnrecorded = await tx.cvVersion
          .findUnique({ where: { blobPathname: pathname }, select: { id: true } })
          .then((row) => row === null)
          .catch(() => false);
        if (stillUnrecorded) {
          await deleteCvBlobQuietly(pathname);
          return { status: "error", message: `${message} The uploaded file was discarded.` };
        }
        console.error(`[admin/cv] Not deleting ${pathname}: couldn't re-confirm it is unrecorded.`);
        return { status: "error", message };
      };

      const limited = await rateLimit(admin.githubId);
      if (limited) return reject(limited);

      try {
        const blob = await readCvBlob(pathname, { fresh: true });
        if (!blob) return { status: "error", message: "The upload couldn't be found. Try again." };

        if (blob.contentType !== CV_CONTENT_TYPE) return reject("Only PDF files are accepted.");
        if (blob.size > CV_MAX_BYTES) return reject(PDF_CHECK_MESSAGES["too-large"]);

        const bytes = await readStreamWithLimit(blob.stream, CV_MAX_BYTES);
        if (!bytes) return reject(PDF_CHECK_MESSAGES["too-large"]);
        const check = checkCvBytes(bytes);
        if (!check.ok) return reject(PDF_CHECK_MESSAGES[check.reason]);

        const sha256 = sha256Hex(bytes);
        const duplicate = await tx.cvVersion.findFirst({ where: { sha256 } });
        if (duplicate) {
          return reject(
            `This file is identical to "${duplicate.originalName}", uploaded ${dateFormat.format(duplicate.createdAt)}.`,
          );
        }

        await tx.cvVersion.create({
          data: {
            blobPathname: pathname,
            originalName: cleanOriginalName(input.originalName),
            sizeBytes: bytes.byteLength,
            sha256,
            uploadedBy: admin.githubLogin,
          },
        });
        return { status: "success", message: "Uploaded. Preview it, then choose Make live." };
      } catch (error) {
        // reject() re-checks first. After a database error the transaction is
        // aborted, the re-check fails, and nothing is deleted.
        console.error("[admin/cv] Checking an upload failed.", describeError(error));
        return reject("Something went wrong checking the upload. Please try again.");
      }
    });
  } catch (error) {
    // The lock, the first lookup or the commit failed: nothing was deleted.
    console.error("[admin/cv] Registering an upload failed before it could be checked.", describeError(error));
    return {
      status: "error",
      message: "Couldn't check the upload right now (database unavailable). Nothing was deleted; please try again.",
    };
  }

  if (result.status === "success") revalidatePath("/admin/cv");
  return result;
}

export async function makeCvLive(_prev: CvActionState, formData: FormData): Promise<CvActionState> {
  const admin = await requireAdmin();
  const id = formData.get("id");
  if (typeof id !== "string" || !ID_PATTERN.test(id)) return { status: "error", message: "Unknown version." };

  const limited = await rateLimit(admin.githubId);
  if (limited) return { status: "error", message: limited };

  let outcome;
  try {
    outcome = await makeCvVersionLive(id);
  } catch (error) {
    console.error("[admin/cv] Make live failed.", describeError(error));
    return { status: "error", message: "Couldn't make this version live: the database didn't respond." };
  }
  if (outcome === "not-found") return { status: "error", message: "That version no longer exists." };
  if (outcome === "already-live") return { status: "success", message: "This version is already live." };

  await purgeCvFromCdn();
  revalidatePath("/admin/cv");
  return { status: "success", message: "Live. /cv.pdf now serves this version." };
}

export async function deleteCv(_prev: CvActionState, formData: FormData): Promise<CvActionState> {
  const admin = await requireAdmin();
  const id = formData.get("id");
  if (typeof id !== "string" || !ID_PATTERN.test(id)) return { status: "error", message: "Unknown version." };

  const limited = await rateLimit(admin.githubId);
  if (limited) return { status: "error", message: limited };

  let outcome;
  try {
    outcome = await deleteCvVersionRow(id);
  } catch (error) {
    console.error("[admin/cv] Delete failed.", describeError(error));
    return { status: "error", message: "Couldn't delete: the database didn't respond. Nothing was deleted." };
  }
  if (outcome.status === "not-found") return { status: "error", message: "That version no longer exists." };
  if (outcome.status === "is-live") {
    return { status: "error", message: "The live version can't be deleted. Make another version live first." };
  }

  // The row is gone (the database is the source of truth); now the file.
  try {
    await deleteCvBlob(outcome.blobPathname);
  } catch (error) {
    console.error(`[admin/cv] Row deleted but blob ${outcome.blobPathname} remains.`, describeError(error));
    revalidatePath("/admin/cv");
    return {
      status: "success",
      message: "Deleted from the history, but the file couldn't be removed from storage. It is no longer reachable.",
    };
  }
  revalidatePath("/admin/cv");
  return { status: "success", message: "Deleted." };
}
