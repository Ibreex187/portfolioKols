// Daily cleanup, run by Vercel Cron (see vercel.json; Hobby allows at most one
// run per day, at some point within the scheduled UTC hour). It deletes expired
// RateLimit rows, so the privacy page's "at the latest within a day" holds even
// when nobody triggers the per-request cleanup in lib/rate-limit.ts.
//
// Vercel sends `Authorization: Bearer ${CRON_SECRET}` with every cron
// request. Anything else gets 401, and so does every request when
// CRON_SECRET is unset. The job is idempotent, because Vercel may invoke a
// run more than once.
import { timingSafeEqual } from "node:crypto";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { describeError } from "@/lib/log";

export const dynamic = "force-dynamic";

function isAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const actual = Buffer.from(header);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function GET(request: Request): Promise<Response> {
  if (!isAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return new Response("Unauthorized", { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  if (!isDatabaseConfigured()) {
    return Response.json({ ok: false, error: "DATABASE_URL not set" }, { status: 503 });
  }

  try {
    const { count } = await getDb().rateLimit.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    return Response.json({ ok: true, deletedRateLimitRows: count }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[cron/cleanup] Failed.", describeError(error));
    return Response.json({ ok: false }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
