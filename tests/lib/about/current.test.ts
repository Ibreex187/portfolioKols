import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aboutChapters } from "@/content/about";

const db = vi.hoisted(() => ({ configured: true, findFirst: vi.fn() }));
vi.mock("@/lib/db", () => ({
  isDatabaseConfigured: () => db.configured,
  getDb: () => ({ aboutVersion: { findFirst: db.findFirst } }),
}));
// No Next.js cache in unit tests: unstable_cache just calls the function.
vi.mock("next/cache", () => ({ unstable_cache: <T>(fn: T) => fn }));

import { getPublicAbout } from "@/lib/about/current";

const stored = aboutChapters.map((c, i) => ({ ...c, title: `Stored ${i}` }));

beforeEach(() => {
  db.configured = true;
  db.findFirst.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
});

describe("getPublicAbout", () => {
  it("uses content/about.ts when the database is not configured, without querying", async () => {
    db.configured = false;
    expect(await getPublicAbout()).toEqual({ chapters: aboutChapters, source: "fallback" });
    expect(db.findFirst).not.toHaveBeenCalled();
  });

  it("serves the live database version", async () => {
    db.findFirst.mockResolvedValue({ id: "v1", content: stored });
    expect(await getPublicAbout()).toEqual({ chapters: stored, source: "database" });
  });

  it("falls back when the database throws", async () => {
    db.findFirst.mockRejectedValue(new Error("connection refused"));
    expect(await getPublicAbout()).toEqual({ chapters: aboutChapters, source: "fallback" });
    expect(console.error).toHaveBeenCalled();
  });

  it("falls back when the database times out (10 s)", async () => {
    vi.useFakeTimers();
    db.findFirst.mockReturnValue(new Promise(() => {})); // never settles
    const result = getPublicAbout();
    await vi.advanceTimersByTimeAsync(9_999);
    let settled = false;
    void result.then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toEqual({ chapters: aboutChapters, source: "fallback" });
  });

  it("falls back when there is no live version yet", async () => {
    db.findFirst.mockResolvedValue(null);
    expect(await getPublicAbout()).toEqual({ chapters: aboutChapters, source: "fallback" });
  });

  it("falls back when the stored row no longer validates", async () => {
    db.findFirst.mockResolvedValue({ id: "bad", content: [{ icon: "nope", title: "", body: "" }] });
    expect(await getPublicAbout()).toEqual({ chapters: aboutChapters, source: "fallback" });
  });
});
