import { describe, expect, it } from "vitest";
import {
  CV_MAX_BYTES,
  checkCvBytes,
  cleanOriginalName,
  cvPathnameForFile,
  formatBytes,
  hasPdfMagic,
  isValidCvPathname,
  readStreamWithLimit,
} from "@/lib/cv/pdf";

const bytes = (text: string) => new TextEncoder().encode(text);

function streamOf(chunks: Uint8Array[]) {
  let cancelled = false;
  let pulled = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pulled < chunks.length) controller.enqueue(chunks[pulled++]);
      else controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });
  return { stream, wasCancelled: () => cancelled, pulled: () => pulled };
}

describe("hasPdfMagic / checkCvBytes", () => {
  it("accepts bytes starting with %PDF-", () => {
    expect(hasPdfMagic(bytes("%PDF-1.7\n…"))).toBe(true);
    expect(checkCvBytes(bytes("%PDF-1.4"))).toEqual({ ok: true });
  });

  it("rejects other content as not-pdf", () => {
    for (const text of ["PK\u0003\u0004", "<html>", " %PDF-1.7", "%PDF", "%pdf-1.7"]) {
      expect(hasPdfMagic(bytes(text))).toBe(false);
      expect(checkCvBytes(bytes(text))).toEqual({ ok: false, reason: "not-pdf" });
    }
  });

  it("rejects an empty file", () => {
    expect(checkCvBytes(new Uint8Array(0))).toEqual({ ok: false, reason: "empty" });
  });

  it("allows exactly the maximum size and rejects one byte more", () => {
    const max = new Uint8Array(CV_MAX_BYTES);
    max.set(bytes("%PDF-"));
    expect(checkCvBytes(max)).toEqual({ ok: true });

    const over = new Uint8Array(CV_MAX_BYTES + 1);
    over.set(bytes("%PDF-"));
    expect(checkCvBytes(over)).toEqual({ ok: false, reason: "too-large" });
  });
});

describe("isValidCvPathname", () => {
  it.each(["cv/my-cv.pdf", "cv/Yusuf_Ibrahim_Kolade_CV-b8ZjOH00S3TNxFX3QLLKE0aBcWc4JB.pdf", "cv/a.b.pdf", "cv/1.pdf"])(
    "accepts %s",
    (pathname) => {
      expect(isValidCvPathname(pathname)).toBe(true);
    },
  );

  it.each([
    "cv/../secret.pdf",
    "cv/..pdf",
    "cv/a..b.pdf",
    "cv/sub/dir.pdf",
    "cv/.hidden.pdf",
    "cv/-dash.pdf",
    "cv/cv.PDF",
    "cv/cv.pdf.exe",
    "cv/.pdf",
    "other/cv.pdf",
    "/cv/cv.pdf",
    "cv\\cv.pdf",
    "cv/space name.pdf",
    `cv/${"a".repeat(152)}.pdf`,
    "",
  ])("rejects %j", (pathname) => {
    expect(isValidCvPathname(pathname)).toBe(false);
  });

  it("rejects non-strings", () => {
    expect(isValidCvPathname(undefined)).toBe(false);
    expect(isValidCvPathname(null)).toBe(false);
    expect(isValidCvPathname(["cv/a.pdf"])).toBe(false);
  });
});

describe("cvPathnameForFile", () => {
  it("keeps a clean name and puts it under cv/", () => {
    expect(cvPathnameForFile("Yusuf_CV.pdf")).toBe("cv/Yusuf_CV.pdf");
  });

  it("replaces unsafe characters and collapses dashes", () => {
    expect(cvPathnameForFile("My CV (2026) final!!.PDF")).toBe("cv/My-CV-2026-final-.pdf");
  });

  it("strips path traversal and leading dots", () => {
    const result = cvPathnameForFile("../../etc/passwd.pdf");
    expect(result).toBe("cv/etc-passwd.pdf");
    expect(isValidCvPathname(result)).toBe(true);
  });

  it("falls back to cv.pdf when nothing usable is left", () => {
    expect(cvPathnameForFile("....pdf")).toBe("cv/cv.pdf");
    expect(cvPathnameForFile("Привет.pdf")).toBe("cv/cv.pdf");
  });

  it("limits the base name to 80 characters", () => {
    expect(cvPathnameForFile(`${"a".repeat(200)}.pdf`)).toBe(`cv/${"a".repeat(80)}.pdf`);
  });

  it("always produces a pathname the server accepts", () => {
    for (const name of ["CV.pdf", "naïve résumé.pdf", "-x-.pdf", "a..b.pdf", " spaced .pdf", "x".repeat(300)]) {
      expect(isValidCvPathname(cvPathnameForFile(name)), name).toBe(true);
    }
  });
});

describe("readStreamWithLimit", () => {
  it("concatenates chunks under the limit", async () => {
    const { stream } = streamOf([bytes("%PDF-"), bytes("1.7"), bytes("\n")]);
    const out = await readStreamWithLimit(stream, 100);
    expect(new TextDecoder().decode(out!)).toBe("%PDF-1.7\n");
  });

  it("accepts exactly the limit", async () => {
    const { stream } = streamOf([new Uint8Array(6), new Uint8Array(4)]);
    expect((await readStreamWithLimit(stream, 10))?.byteLength).toBe(10);
  });

  it("returns null and cancels the stream as soon as it passes the limit", async () => {
    const { stream, wasCancelled, pulled } = streamOf([
      new Uint8Array(6),
      new Uint8Array(6),
      new Uint8Array(6),
      new Uint8Array(6),
    ]);
    expect(await readStreamWithLimit(stream, 10)).toBeNull();
    expect(wasCancelled()).toBe(true);
    expect(pulled()).toBeLessThan(4);
  });

  it("returns an empty array for an empty stream", async () => {
    const { stream } = streamOf([]);
    expect((await readStreamWithLimit(stream, 10))?.byteLength).toBe(0);
  });
});

describe("cleanOriginalName / formatBytes", () => {
  it("removes control characters and trims", () => {
    expect(cleanOriginalName("  my\u0000cv\u001f.pdf\n")).toBe("mycv.pdf");
    expect(cleanOriginalName("")).toBe("cv.pdf");
    expect(cleanOriginalName(42)).toBe("cv.pdf");
    expect(cleanOriginalName("x".repeat(300))).toHaveLength(200);
  });

  it("formats sizes", () => {
    expect(formatBytes(584)).toBe("584 B");
    expect(formatBytes(33_536)).toBe("33 KB");
    expect(formatBytes(CV_MAX_BYTES)).toBe("5.0 MB");
  });
});
