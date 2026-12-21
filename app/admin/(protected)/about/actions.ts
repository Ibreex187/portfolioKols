"use server";
// Server actions for /admin/about. Order in each action: requireAdmin(),
// then the admin rate limit (fails closed), then validation, then the write,
// then updateTag so the public /about page shows the change on its next request.
import { updateTag } from "next/cache";
import { requireAdmin } from "@/lib/admin/auth";
import {
  createAboutVersion,
  getAboutForEditing,
  restoreAboutVersion,
} from "@/lib/admin/about";
import { ABOUT_CACHE_TAG } from "@/lib/about/current";
import { parseAboutFormData, type AboutFieldErrors } from "@/lib/about/schema";
import { checkAdminRateLimit } from "@/lib/rate-limit";
import type { AboutChapter } from "@/lib/types";
import { describeError } from "@/lib/log";

export type SaveAboutState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: AboutFieldErrors;
  /** Increments on every submission, so the form remounts with `values`. */
  submission: number;
  /** The live version this state belongs to. If the live version changes in
   *  some other way (e.g. a restore), the form discards this state and shows
   *  the live content instead of stale values. */
  versionId?: string | null;
  /** The save was refused because the live version changed meanwhile. */
  conflict?: boolean;
  /** What the form should show after this submission (the user's input on
   *  error, so nothing typed is lost). */
  values?: { icon: string; title: string; body: string }[];
};

export type RestoreAboutState = { status: "idle" | "success" | "error"; message?: string };

const RATE_LIMITED = "Too many changes in a short time. Wait a few minutes and try again.";
const RATE_LIMIT_UNAVAILABLE =
  "The rate-limit check is unavailable, so nothing was changed. Try again shortly.";

function readRawValues(formData: FormData): SaveAboutState["values"] {
  return Array.from({ length: 4 }, (_, i) => ({
    icon: String(formData.get(`chapter-${i}-icon`) ?? ""),
    title: String(formData.get(`chapter-${i}-title`) ?? ""),
    body: String(formData.get(`chapter-${i}-body`) ?? ""),
  }));
}

const sameContent = (a: AboutChapter[], b: AboutChapter[]) =>
  JSON.stringify(a) === JSON.stringify(b);

export async function saveAbout(
  prev: SaveAboutState,
  formData: FormData,
): Promise<SaveAboutState> {
  const admin = await requireAdmin();
  const submission = prev.submission + 1;
  const values = readRawValues(formData);
  // The version the form was showing when it was submitted ("" = fallback).
  const rawBase = formData.get("baseVersionId");
  const baseVersionId = typeof rawBase === "string" && rawBase ? rawBase : null;
  const errorState = (message: string, fieldErrors?: AboutFieldErrors): SaveAboutState => ({
    status: "error",
    message,
    fieldErrors,
    submission,
    values,
    versionId: baseVersionId,
  });

  const limit = await checkAdminRateLimit("about", admin.githubId);
  if (!limit.allowed) {
    return errorState(limit.source === "unavailable" ? RATE_LIMIT_UNAVAILABLE : RATE_LIMITED);
  }

  const parsed = parseAboutFormData(formData);
  if (!parsed.success) {
    return errorState(parsed.fieldErrors.form ?? "Please fix the errors below.", parsed.fieldErrors);
  }

  let newVersionId: string;
  try {
    const current = await getAboutForEditing();
    // Another tab restored or saved since this form was loaded: don't
    // silently overwrite that. The user's input is kept in the form.
    if (current.currentVersionId !== baseVersionId) {
      return {
        ...errorState(
          "Not saved: the live version changed while you were editing (a restore, or another tab). The form now shows the live version; make your edit again.",
        ),
        conflict: true,
      };
    }
    if (current.currentVersionId && sameContent(current.chapters, parsed.chapters)) {
      return {
        status: "success",
        message: "No changes to save.",
        submission,
        values: parsed.chapters,
        versionId: current.currentVersionId,
      };
    }
    newVersionId = await createAboutVersion(parsed.chapters);
  } catch (error) {
    console.error("[admin/about] Save failed.", describeError(error));
    return errorState("Couldn't save: the database didn't respond. Nothing was changed.");
  }

  updateTag(ABOUT_CACHE_TAG);
  return {
    status: "success",
    message: "Saved. The About page now shows this version.",
    submission,
    values: parsed.chapters,
    versionId: newVersionId,
  };
}

export async function restoreAbout(
  _prev: RestoreAboutState,
  formData: FormData,
): Promise<RestoreAboutState> {
  const admin = await requireAdmin();

  const id = formData.get("id");
  if (typeof id !== "string" || !/^[a-z0-9]{1,40}$/.test(id)) {
    return { status: "error", message: "Unknown version." };
  }

  const limit = await checkAdminRateLimit("about", admin.githubId);
  if (!limit.allowed) {
    return {
      status: "error",
      message: limit.source === "unavailable" ? RATE_LIMIT_UNAVAILABLE : RATE_LIMITED,
    };
  }

  let outcome;
  try {
    outcome = await restoreAboutVersion(id);
  } catch (error) {
    console.error("[admin/about] Restore failed.", describeError(error));
    return { status: "error", message: "Couldn't restore: the database didn't respond." };
  }

  switch (outcome) {
    case "restored":
      updateTag(ABOUT_CACHE_TAG);
      return { status: "success", message: "Restored. This version is now live." };
    case "already-current":
      return { status: "success", message: "This version is already live." };
    case "invalid":
      return { status: "error", message: "This version no longer passes validation, so it can't be restored." };
    case "not-found":
      return { status: "error", message: "That version no longer exists." };
  }
}
