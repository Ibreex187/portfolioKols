import { describe, expect, it } from "vitest";
import {
  ABOUT_BODY_MAX,
  ABOUT_TITLE_MAX,
  parseAboutContent,
  parseAboutFormData,
} from "@/lib/about/schema";
import { aboutChapters } from "@/content/about";

const chapter = (i: number) => ({ icon: "book", title: `Title ${i}`, body: `Body ${i}` });
const four = () => [0, 1, 2, 3].map(chapter);

describe("parseAboutContent", () => {
  it("accepts four valid chapters and trims whitespace", () => {
    const input = four();
    input[0] = { icon: "code", title: "  Padded  ", body: "\n Body \n" };
    const result = parseAboutContent(input);
    expect(result.success).toBe(true);
    if (result.success) expect(result.chapters[0]).toEqual({ icon: "code", title: "Padded", body: "Body" });
  });

  it("accepts the committed content/about.ts (the public fallback)", () => {
    expect(parseAboutContent(aboutChapters).success).toBe(true);
  });

  it.each([0, 3, 5])("refuses %i chapters with a form-level error", (count) => {
    const result = parseAboutContent(Array.from({ length: count }, (_, i) => chapter(i)));
    expect(result.success).toBe(false);
    if (!result.success) expect(result.fieldErrors.form).toMatch(/exactly 4 chapters/);
  });

  it("refuses non-arrays", () => {
    expect(parseAboutContent(null).success).toBe(false);
    expect(parseAboutContent({ 0: chapter(0) }).success).toBe(false);
  });

  it("enforces the title and body maximum lengths (after trimming)", () => {
    const atMax = four();
    atMax[1] = { icon: "book", title: "t".repeat(ABOUT_TITLE_MAX), body: "b".repeat(ABOUT_BODY_MAX) };
    expect(parseAboutContent(atMax).success).toBe(true);

    const over = four();
    over[1] = { icon: "book", title: "t".repeat(ABOUT_TITLE_MAX + 1), body: "b".repeat(ABOUT_BODY_MAX + 1) };
    const result = parseAboutContent(over);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors["chapter-1-title"]).toMatch(/80 characters/);
      expect(result.fieldErrors["chapter-1-body"]).toMatch(/800 characters/);
    }
  });

  it("refuses empty or whitespace-only title and body", () => {
    const input = four();
    input[2] = { icon: "book", title: "   ", body: "" };
    const result = parseAboutContent(input);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors["chapter-2-title"]).toBe("Enter a title.");
      expect(result.fieldErrors["chapter-2-body"]).toBe("Enter the chapter text.");
    }
  });

  it("refuses an unknown icon", () => {
    const input = four();
    input[3] = { ...chapter(3), icon: "rocket" };
    const result = parseAboutContent(input);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.fieldErrors["chapter-3-icon"]).toBe("Choose an icon from the list.");
  });

  it("refuses extra keys on a chapter", () => {
    const input: Record<string, unknown>[] = four();
    input[0] = { ...chapter(0), html: "<script>alert(1)</script>" };
    const result = parseAboutContent(input);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.fieldErrors.form).toBeDefined();
  });

  it("refuses non-string fields", () => {
    const input: Record<string, unknown>[] = four();
    input[0] = { icon: "book", title: 42, body: ["x"] };
    expect(parseAboutContent(input).success).toBe(false);
  });
});

describe("parseAboutFormData", () => {
  it("rebuilds four chapters from chapter-<i>-<field> names", () => {
    const form = new FormData();
    four().forEach((c, i) => {
      form.set(`chapter-${i}-icon`, c.icon);
      form.set(`chapter-${i}-title`, c.title);
      form.set(`chapter-${i}-body`, c.body);
    });
    const result = parseAboutFormData(form);
    expect(result).toEqual({ success: true, chapters: four() });
  });

  it("reports missing fields against the field name", () => {
    const form = new FormData();
    const result = parseAboutFormData(form);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.fieldErrors["chapter-0-title"]).toBe("Enter a title.");
      expect(result.fieldErrors["chapter-3-icon"]).toBe("Choose an icon from the list.");
    }
  });
});
