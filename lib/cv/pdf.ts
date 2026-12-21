// CV file rules and checks. Pure and browser-safe: no Node, Blob, database or
// Next.js imports, so it can be unit-tested and shared by the client uploader,
// the upload-token route and the server action that registers an upload.
// (Hashing lives in lib/cv/storage.ts, which is server-only.)

export const CV_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const CV_CONTENT_TYPE = "application/pdf";
/** Name the browser saves /cv.pdf as. */
export const CV_DOWNLOAD_FILENAME = "Yusuf_Ibrahim_Kolade_CV.pdf";

/** Every CV blob lives under cv/ and ends in .pdf. Blob appends a random
 *  suffix before the extension (addRandomSuffix), e.g. cv/my-cv-Ab12Cd.pdf. */
const CV_PATHNAME = /^cv\/[A-Za-z0-9][A-Za-z0-9._-]{0,150}\.pdf$/;

export function isValidCvPathname(pathname: unknown): pathname is string {
  return typeof pathname === "string" && CV_PATHNAME.test(pathname) && !pathname.includes("..");
}

/** Turns an uploaded file name into the safe pathname requested from Blob.
 *  Runs in the browser. The server re-validates the result. */
export function cvPathnameForFile(fileName: string): string {
  const base = fileName
    .replace(/\.pdf$/i, "")
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/\.{2,}/g, ".") // ".." is never valid (see isValidCvPathname)
    .replace(/^[^A-Za-z0-9]+/, "")
    .replace(/-+/g, "-")
    .slice(0, 80);
  return `cv/${base || "cv"}.pdf`;
}

/** Display name kept for the history list: trimmed, control characters removed. */
export function cleanOriginalName(name: unknown): string {
  const cleaned = typeof name === "string" ? name.replace(/[\u0000-\u001f\u007f]/g, "").trim() : "";
  return (cleaned || "cv.pdf").slice(0, 200);
}

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/** True if the bytes start with the PDF header "%PDF-". */
export function hasPdfMagic(bytes: Uint8Array): boolean {
  return PDF_MAGIC.every((byte, i) => bytes[i] === byte);
}

export type PdfCheck =
  | { ok: true }
  | { ok: false; reason: "empty" | "too-large" | "not-pdf" };

/** Size and header checks run on the stored bytes before a version is created. */
export function checkCvBytes(bytes: Uint8Array): PdfCheck {
  if (bytes.byteLength === 0) return { ok: false, reason: "empty" };
  if (bytes.byteLength > CV_MAX_BYTES) return { ok: false, reason: "too-large" };
  if (!hasPdfMagic(bytes)) return { ok: false, reason: "not-pdf" };
  return { ok: true };
}

export const PDF_CHECK_MESSAGES: Record<Exclude<PdfCheck, { ok: true }>["reason"], string> = {
  empty: "The file is empty.",
  "too-large": "The file is larger than 5 MB.",
  "not-pdf": "That file isn't a PDF (it doesn't start with %PDF-).",
};

/** Reads a stream into memory, stopping as soon as it passes `limit` bytes, so
 *  an oversized blob can't exhaust memory. Returns null if it was too large. */
export async function readStreamWithLimit(
  stream: ReadableStream<Uint8Array>,
  limit: number,
): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
