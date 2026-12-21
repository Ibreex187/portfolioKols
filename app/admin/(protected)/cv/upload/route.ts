// POST /admin/cv/upload: issues short-lived client-upload tokens for the
// private Blob store. The browser then uploads the PDF straight to Blob, so the
// file never passes through a function (no 4.5 MB request limit).
//
// Guards, in order: requireAdminApi() (401 for anyone else), the admin rate
// limit (fails closed, 429/503), then the token's own constraints: PDF only,
// max 5 MB, pathname cv/<name>.pdf, random suffix, no overwrite, valid for
// 10 minutes. Blob enforces the type and size limits on the upload itself.
//
// Only token requests are accepted. No onUploadCompleted is registered (it
// can't reach localhost), so Blob never calls back here. Upload completion
// is handled by the registerCvUpload server action.
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requireAdminApi } from "@/lib/admin/auth";
import { CV_CONTENT_TYPE, CV_MAX_BYTES, isValidCvPathname } from "@/lib/cv/pdf";
import { isBlobConfigured } from "@/lib/cv/storage";
import { checkAdminRateLimit } from "@/lib/rate-limit";
import { describeError } from "@/lib/log";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const fail = (status: number, error: string) => Response.json({ error }, { status, headers: NO_STORE });

export async function POST(request: Request): Promise<Response> {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;

  if (!isBlobConfigured()) return fail(503, "Blob storage isn't configured.");

  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return fail(400, "Invalid request.");
  }
  if (body?.type !== "blob.generate-client-token") return fail(400, "Unsupported request.");

  const limit = await checkAdminRateLimit("cv", admin.githubId);
  if (!limit.allowed) {
    return limit.source === "unavailable"
      ? fail(503, "The rate-limit check is unavailable, so the upload was refused. Try again shortly.")
      : fail(429, "Too many changes in a short time. Wait a few minutes and try again.");
  }

  try {
    const result = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (pathname) => {
        if (!isValidCvPathname(pathname)) throw new Error("Invalid pathname.");
        return {
          allowedContentTypes: [CV_CONTENT_TYPE],
          maximumSizeInBytes: CV_MAX_BYTES,
          addRandomSuffix: true,
          allowOverwrite: false,
          validUntil: Date.now() + 10 * 60 * 1000,
          tokenPayload: JSON.stringify({ githubId: admin.githubId }),
        };
      },
    });
    return Response.json(result, { headers: NO_STORE });
  } catch (error) {
    console.error("[admin/cv/upload] Token request rejected.", describeError(error));
    return fail(400, "Upload refused.");
  }
}
