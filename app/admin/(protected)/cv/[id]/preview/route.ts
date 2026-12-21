// GET /admin/cv/<id>/preview: shows any CV version (live or not) to the admin,
// streamed from the private Blob store. Never cached: "private, no-store" keeps
// it out of the CDN and the browser cache, and the X-Robots-Tag for /admin
// comes from next.config.ts.
import { requireAdminApi } from "@/lib/admin/auth";
import { getCvVersion } from "@/lib/admin/cv";
import { CV_CONTENT_TYPE } from "@/lib/cv/pdf";
import { readCvBlob } from "@/lib/cv/storage";
import { describeError } from "@/lib/log";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

export async function GET(
  _request: Request,
  ctx: RouteContext<"/admin/cv/[id]/preview">,
): Promise<Response> {
  const admin = await requireAdminApi();
  if (admin instanceof Response) return admin;

  const { id } = await ctx.params;
  if (!/^[a-z0-9]{1,40}$/.test(id)) return new Response("Not found", { status: 404, headers: NO_STORE });

  try {
    const row = await getCvVersion(id);
    const blob = row && (await readCvBlob(row.blobPathname));
    if (!row || !blob) return new Response("Not found", { status: 404, headers: NO_STORE });

    // ASCII-only filename for the header; the stored name may contain anything.
    const asciiName = row.originalName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    return new Response(blob.stream, {
      headers: {
        ...NO_STORE,
        "Content-Type": CV_CONTENT_TYPE,
        "Content-Length": String(blob.size),
        "Content-Disposition": `inline; filename="${asciiName}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("[admin/cv/preview] Failed.", describeError(error));
    return new Response("Preview unavailable", { status: 503, headers: NO_STORE });
  }
}
