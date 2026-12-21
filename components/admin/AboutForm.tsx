"use client";
// The About editor: four chapters, each with an icon, title and text. Server-
// side validation errors appear under each field. After any submission the
// form remounts (key = submission) with the values the server returned, so
// nothing typed is lost when validation fails.
//
// versionId is the live version the page was rendered with. The inputs are
// uncontrolled, so without it a Restore would leave the old text in the form
// and the next Save would undo the restore. When the live version changes,
// the form remounts with the live content and drops the old message.
// Success messages are shown in the page's status area (AdminStatus).
import { useActionState } from "react";
import { saveAbout, type SaveAboutState } from "@/app/admin/(protected)/about/actions";
import { useAdminStatus } from "@/components/admin/AdminStatus";
import { ABOUT_BODY_MAX, ABOUT_TITLE_MAX } from "@/lib/about/schema";
import { ICON_KEYS, type AboutChapter } from "@/lib/types";

const inputClasses =
  "mt-1 block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const errorClasses = "mt-1 text-sm text-red-600 dark:text-red-400";

export function AboutForm({
  initial,
  versionId,
}: {
  initial: AboutChapter[];
  versionId: string | null;
}) {
  const report = useAdminStatus();
  const [state, formAction, pending] = useActionState<SaveAboutState, FormData>(
    async (prev, formData) => {
      const result = await saveAbout(prev, formData);
      // Success goes to the page's status area: a save changes the live
      // version, which remounts this form. Errors stay here, by the fields.
      if (result.status === "success") report(result);
      return result;
    },
    { status: "idle", submission: 0 },
  );
  // Only trust the last submission's state if it belongs to the live version.
  const current = state.submission > 0 && state.versionId === versionId;
  const chapters = (current && state.values) || initial;
  const errors = (current && state.fieldErrors) || {};
  // A refused stale save is the one message shown against a newer version.
  const message = state.status === "error" && (current || state.conflict) ? state.message : undefined;

  return (
    <form
      key={`${versionId ?? "fallback"}-${state.submission}`}
      action={formAction}
      className="flex flex-col gap-8"
      noValidate
    >
      <input type="hidden" name="baseVersionId" value={versionId ?? ""} />
      {chapters.map((chapter, i) => {
        const id = (field: string) => `chapter-${i}-${field}`;
        const described = (field: string) => (errors[id(field)] ? `${id(field)}-error` : undefined);
        return (
          <fieldset key={i} className="flex flex-col gap-4 rounded-md border border-border p-4">
            <legend className="px-1 text-sm font-medium text-foreground">Chapter {i + 1}</legend>

            <div>
              <label htmlFor={id("icon")} className="block text-sm font-medium text-foreground">
                Icon
              </label>
              <select
                id={id("icon")}
                name={id("icon")}
                defaultValue={chapter.icon}
                aria-invalid={errors[id("icon")] ? true : undefined}
                aria-describedby={described("icon")}
                className={inputClasses}
              >
                {ICON_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
              {errors[id("icon")] && (
                <p id={`${id("icon")}-error`} className={errorClasses}>
                  {errors[id("icon")]}
                </p>
              )}
            </div>

            <div>
              <label htmlFor={id("title")} className="block text-sm font-medium text-foreground">
                Title <span className="text-muted-foreground">(max {ABOUT_TITLE_MAX})</span>
              </label>
              <input
                id={id("title")}
                name={id("title")}
                type="text"
                defaultValue={chapter.title}
                aria-invalid={errors[id("title")] ? true : undefined}
                aria-describedby={described("title")}
                className={inputClasses}
              />
              {errors[id("title")] && (
                <p id={`${id("title")}-error`} className={errorClasses}>
                  {errors[id("title")]}
                </p>
              )}
            </div>

            <div>
              <label htmlFor={id("body")} className="block text-sm font-medium text-foreground">
                Text <span className="text-muted-foreground">(max {ABOUT_BODY_MAX})</span>
              </label>
              <textarea
                id={id("body")}
                name={id("body")}
                rows={5}
                defaultValue={chapter.body}
                aria-invalid={errors[id("body")] ? true : undefined}
                aria-describedby={described("body")}
                className={inputClasses}
              />
              {errors[id("body")] && (
                <p id={`${id("body")}-error`} className={errorClasses}>
                  {errors[id("body")]}
                </p>
              )}
            </div>
          </fieldset>
        );
      })}

      {message && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {message}
        </p>
      )}

      <div>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-accent-foreground transition-colors hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
