// The delete rule in registerCvUpload: a blob is deleted only after the
// database has positively confirmed its pathname is NOT a recorded version.
import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  lockFails: false,
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
  rateLimit: vi.fn(),
  readCvBlob: vi.fn(),
  deleteCvBlob: vi.fn(),
  deleteCvBlobQuietly: vi.fn(),
  revalidatePath: vi.fn(),
}));

const ADMIN = { githubId: 12345678, githubLogin: "Ibreex187" };
vi.mock("@/lib/admin/auth", () => ({ requireAdmin: async () => ADMIN }));
vi.mock("@/lib/admin/cv", () => ({
  withCvPathnameLock: async (_pathname: string, fn: (tx: unknown, admin: unknown) => Promise<unknown>) => {
    if (m.lockFails) throw new Error("could not acquire lock: connection refused");
    return fn({ cvVersion: { findUnique: m.findUnique, findFirst: m.findFirst, create: m.create } }, ADMIN);
  },
  makeCvVersionLive: vi.fn(),
  deleteCvVersionRow: vi.fn(),
}));
vi.mock("@/lib/cv/storage", () => ({
  readCvBlob: m.readCvBlob,
  deleteCvBlob: m.deleteCvBlob,
  deleteCvBlobQuietly: m.deleteCvBlobQuietly,
  sha256Hex: (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex"),
}));
vi.mock("@/lib/rate-limit", () => ({ checkAdminRateLimit: m.rateLimit }));
vi.mock("@/lib/cv/live", () => ({ purgeCvFromCdn: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));

import { registerCvUpload } from "@/app/admin/(protected)/cv/actions";

const PATHNAME = "cv/My-CV-Ab12Cd34Ef56Gh78Ij90Kl12Mn34Op.pdf";
const RECORDED = { id: "cmrecorded0001" };

function blobOf(text: string, overrides: Partial<{ contentType: string; size: number }> = {}) {
  const bytes = new TextEncoder().encode(text);
  return {
    stream: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    }),
    size: bytes.byteLength,
    contentType: "application/pdf",
    etag: '"e"',
    ...overrides,
  };
}

const register = () => registerCvUpload({ pathname: PATHNAME, originalName: "My CV.pdf" });

beforeEach(() => {
  m.lockFails = false;
  for (const fn of [m.findUnique, m.findFirst, m.create, m.rateLimit, m.readCvBlob, m.deleteCvBlob, m.deleteCvBlobQuietly]) {
    fn.mockReset();
  }
  m.findUnique.mockResolvedValue(null); // unrecorded unless a test says otherwise
  m.findFirst.mockResolvedValue(null); // no duplicate
  m.create.mockResolvedValue({ id: "cmnew0001" });
  m.rateLimit.mockResolvedValue({ allowed: true, source: "database" });
  m.readCvBlob.mockResolvedValue(blobOf("%PDF-1.7 test"));
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("a recorded pathname is never deleted", () => {
  it("when not rate-limited", async () => {
    m.findUnique.mockResolvedValue(RECORDED);
    expect(await register()).toEqual({ status: "error", message: "This upload is already recorded." });
    expect(m.deleteCvBlobQuietly).not.toHaveBeenCalled();
    expect(m.deleteCvBlob).not.toHaveBeenCalled();
    expect(m.readCvBlob).not.toHaveBeenCalled();
  });

  it.each([
    ["rate-limited", { allowed: false, source: "database" }],
    ["the rate-limit check is unavailable", { allowed: false, source: "unavailable" }],
  ])("when %s (the lookup runs before the rate limit)", async (_label, limit) => {
    m.findUnique.mockResolvedValue(RECORDED);
    m.rateLimit.mockResolvedValue(limit);
    expect(await register()).toEqual({ status: "error", message: "This upload is already recorded." });
    expect(m.rateLimit).not.toHaveBeenCalled();
    expect(m.deleteCvBlobQuietly).not.toHaveBeenCalled();
    expect(m.deleteCvBlob).not.toHaveBeenCalled();
  });

  it("when the row appears between the first lookup and the delete", async () => {
    m.findUnique.mockResolvedValueOnce(null).mockResolvedValue(RECORDED);
    m.rateLimit.mockResolvedValue({ allowed: false, source: "database" });
    const result = await register();
    expect(result.status).toBe("error");
    expect(result.message).not.toContain("discarded");
    expect(m.deleteCvBlobQuietly).not.toHaveBeenCalled();
  });
});

describe("a database failure deletes nothing", () => {
  it("when the first lookup fails", async () => {
    m.findUnique.mockRejectedValue(new Error("connection refused"));
    const result = await register();
    expect(result.status).toBe("error");
    expect(result.message).toMatch(/database unavailable.*Nothing was deleted/);
    expect(m.deleteCvBlobQuietly).not.toHaveBeenCalled();
  });

  it("when the lock can't be taken", async () => {
    m.lockFails = true;
    expect((await register()).message).toMatch(/Nothing was deleted/);
    expect(m.deleteCvBlobQuietly).not.toHaveBeenCalled();
    expect(m.findUnique).not.toHaveBeenCalled();
  });

  it("when the re-check before the delete fails", async () => {
    m.findUnique.mockResolvedValueOnce(null).mockRejectedValue(new Error("connection reset"));
    m.rateLimit.mockResolvedValue({ allowed: false, source: "database" });
    const result = await register();
    expect(result.status).toBe("error");
    expect(result.message).not.toContain("discarded");
    expect(m.deleteCvBlobQuietly).not.toHaveBeenCalled();
  });

  it("when a write fails mid-check (the aborted transaction fails the re-check)", async () => {
    m.create.mockRejectedValue(new Error("current transaction is aborted"));
    m.findUnique.mockResolvedValueOnce(null).mockRejectedValue(new Error("current transaction is aborted"));
    const result = await register();
    expect(result.status).toBe("error");
    expect(m.deleteCvBlobQuietly).not.toHaveBeenCalled();
  });

  it("logs a useful line, not a bare object", async () => {
    m.findUnique.mockRejectedValue(new Error("connection refused"));
    await register();
    expect(console.error).toHaveBeenCalledWith(expect.any(String), "Error: connection refused");
  });
});

describe("a rejected, unrecorded upload is deleted", () => {
  const cases: [string, () => void, RegExp][] = [
    ["rate-limited", () => m.rateLimit.mockResolvedValue({ allowed: false, source: "database" }), /Too many changes/],
    [
      "rate-limit check unavailable",
      () => m.rateLimit.mockResolvedValue({ allowed: false, source: "unavailable" }),
      /rate-limit check is unavailable/,
    ],
    ["not a PDF", () => m.readCvBlob.mockResolvedValue(blobOf("PK\u0003\u0004 zip")), /isn't a PDF/],
    ["empty", () => m.readCvBlob.mockResolvedValue(blobOf("")), /empty/],
    [
      "wrong content type",
      () => m.readCvBlob.mockResolvedValue(blobOf("%PDF-1.7", { contentType: "text/html" })),
      /Only PDF files/,
    ],
    [
      "too large (declared size)",
      () => m.readCvBlob.mockResolvedValue(blobOf("%PDF-1.7", { size: 5 * 1024 * 1024 + 1 })),
      /larger than 5 MB/,
    ],
    [
      "a duplicate of an existing version",
      () => m.findFirst.mockResolvedValue({ originalName: "Old.pdf", createdAt: new Date("2026-12-01T10:00:00Z") }),
      /identical to "Old.pdf"/,
    ],
    ["unreadable (Blob error)", () => m.readCvBlob.mockRejectedValue(new Error("blob 503")), /went wrong/],
  ];

  it.each(cases)("when %s", async (_label, arrange, message) => {
    arrange();
    const result = await register();
    expect(result.status).toBe("error");
    expect(result.message).toMatch(message);
    expect(result.message).toMatch(/The uploaded file was discarded\.$/);
    expect(m.deleteCvBlobQuietly).toHaveBeenCalledTimes(1);
    expect(m.deleteCvBlobQuietly).toHaveBeenCalledWith(PATHNAME);
    expect(m.create).not.toHaveBeenCalled();
    // The delete came after a second, successful "not recorded" answer.
    expect(m.findUnique).toHaveBeenCalledTimes(2);
  });
});

describe("other paths", () => {
  it("records a valid, new PDF and deletes nothing", async () => {
    const result = await register();
    expect(result).toEqual({ status: "success", message: "Uploaded. Preview it, then choose Make live." });
    expect(m.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        blobPathname: PATHNAME,
        originalName: "My CV.pdf",
        uploadedBy: "Ibreex187",
        sha256: createHash("sha256").update("%PDF-1.7 test").digest("hex"),
      }),
    });
    expect(m.deleteCvBlobQuietly).not.toHaveBeenCalled();
    expect(m.revalidatePath).toHaveBeenCalledWith("/admin/cv");
  });

  it("deletes nothing when the blob doesn't exist", async () => {
    m.readCvBlob.mockResolvedValue(null);
    expect((await register()).message).toMatch(/couldn't be found/);
    expect(m.deleteCvBlobQuietly).not.toHaveBeenCalled();
  });

  it.each(["../cv/x.pdf", "cv/../x.pdf", "other/x.pdf", "cv/x.txt", undefined])(
    "refuses a pathname outside cv/ (%j) without touching anything",
    async (pathname) => {
      const result = await registerCvUpload({ pathname: pathname as string, originalName: "x.pdf" });
      expect(result).toEqual({ status: "error", message: "Unknown upload." });
      expect(m.findUnique).not.toHaveBeenCalled();
      expect(m.deleteCvBlobQuietly).not.toHaveBeenCalled();
    },
  );
});
