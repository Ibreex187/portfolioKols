// Validation for the About page content. The shape is exactly that of
// content/about.ts: an array of four chapters, each { icon, title, body }.
// Pure module (no database, no Next.js), shared by the admin save action,
// the public reader (which re-validates stored rows) and the unit tests.
import { z } from "zod";
import { ICON_KEYS, type AboutChapter } from "@/lib/types";

export const ABOUT_CHAPTER_COUNT = 4;
export const ABOUT_TITLE_MAX = 80;
export const ABOUT_BODY_MAX = 800;

export const aboutChapterSchema = z.strictObject({
  icon: z.enum(ICON_KEYS, { error: "Choose an icon from the list." }),
  title: z
    .string({ error: "Enter a title." })
    .trim()
    .min(1, "Enter a title.")
    .max(ABOUT_TITLE_MAX, `Keep the title to ${ABOUT_TITLE_MAX} characters or fewer.`),
  body: z
    .string({ error: "Enter the chapter text." })
    .trim()
    .min(1, "Enter the chapter text.")
    .max(ABOUT_BODY_MAX, `Keep the text to ${ABOUT_BODY_MAX} characters or fewer.`),
});

export const aboutContentSchema = z
  .array(aboutChapterSchema)
  .length(ABOUT_CHAPTER_COUNT, `The About page needs exactly ${ABOUT_CHAPTER_COUNT} chapters.`);

// Compile-time check that the schema's output stays identical to AboutChapter.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const _schemaMatchesType: Same<z.output<typeof aboutChapterSchema>, AboutChapter> = true;
void _schemaMatchesType;

/** Form field names: chapter-0-icon, chapter-0-title, chapter-0-body, … */
export function aboutFieldName(index: number, field: keyof AboutChapter): string {
  return `chapter-${index}-${field}`;
}

/** Errors keyed by form field name, plus one form-level message. */
export type AboutFieldErrors = Partial<Record<string, string>>;

export type AboutParseResult =
  | { success: true; chapters: AboutChapter[] }
  | { success: false; fieldErrors: AboutFieldErrors };

/** Validates any value (form data rebuilt into chapters, or a stored JSON row). */
export function parseAboutContent(value: unknown): AboutParseResult {
  const parsed = aboutContentSchema.safeParse(value);
  if (parsed.success) return { success: true, chapters: parsed.data };

  const fieldErrors: AboutFieldErrors = {};
  for (const issue of parsed.error.issues) {
    const [index, field] = issue.path;
    const key =
      typeof index === "number" && typeof field === "string"
        ? aboutFieldName(index, field as keyof AboutChapter)
        : "form";
    fieldErrors[key] ??= issue.message; // keep the first error per field
  }
  return { success: false, fieldErrors };
}

/** Rebuilds the chapters array from the admin form and validates it. */
export function parseAboutFormData(formData: FormData): AboutParseResult {
  const chapters = Array.from({ length: ABOUT_CHAPTER_COUNT }, (_, i) => ({
    icon: formData.get(aboutFieldName(i, "icon")),
    title: formData.get(aboutFieldName(i, "title")),
    body: formData.get(aboutFieldName(i, "body")),
  }));
  return parseAboutContent(chapters);
}
