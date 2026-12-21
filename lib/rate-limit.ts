// Rate limiting backed by Postgres (the RateLimit table), shared by every
// serverless instance, with two failure policies:
//
// - Public contact form: FAIL OPEN. If the database is not configured or the
//   query fails, fall back to the old per-instance in-memory limiter and log
//   it, so an outage never stops people reaching me.
// - Admin actions: FAIL CLOSED. If the database check fails, the action is
//   refused.
//
// Privacy: IP addresses are never stored. The key is an HMAC-SHA256 of the IP,
// keyed with a secret derived from AUTH_SECRET, so the stored value can't be
// reversed by hashing all 2^32 IPv4 addresses. Rows hold only that hash, a
// counter and timestamps, and expired rows are deleted on each check.
import "server-only";
import { createHmac } from "node:crypto";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { describeError } from "@/lib/log";

export type RateLimitRule = { limit: number; windowMs: number };

export type RateLimitResult = {
  allowed: boolean;
  /** Which store decided: "database", "memory" (contact fallback), or
   *  "unavailable" (admin, database failed, refused). */
  source: "database" | "memory" | "unavailable";
};

export const CONTACT_RULE: RateLimitRule = { limit: 3, windowMs: 10 * 60 * 1000 };
export const ADMIN_WRITE_RULE: RateLimitRule = { limit: 20, windowMs: 10 * 60 * 1000 };

// ---------------------------------------------------------------------------
// Postgres fixed-window counter

/** Start of the fixed window containing `now`. */
export function windowStartFor(now: number, windowMs: number): Date {
  return new Date(Math.floor(now / windowMs) * windowMs);
}

/** Counts one hit and returns the count for the current window. A single
 *  INSERT … ON CONFLICT … RETURNING, so concurrent hits never lose updates. */
async function hitDatabase(key: string, rule: RateLimitRule, now: number): Promise<number> {
  const db = getDb();
  const windowStart = windowStartFor(now, rule.windowMs);
  const expiresAt = new Date(windowStart.getTime() + rule.windowMs);

  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "windowStart", "count", "expiresAt")
    VALUES (${key}, ${windowStart}, 1, ${expiresAt})
    ON CONFLICT ("key", "windowStart")
    DO UPDATE SET "count" = "RateLimit"."count" + 1
    RETURNING "count"`;

  // Opportunistic cleanup of expired windows (indexed on expiresAt). Its
  // failure must not affect the decision, so errors are only logged.
  await db.rateLimit
    .deleteMany({ where: { expiresAt: { lt: new Date(now) } } })
    .catch((error: unknown) => console.error("[rate-limit] Cleanup failed.", describeError(error)));

  const count = Number(rows[0]?.count);
  if (!Number.isFinite(count)) throw new Error("RateLimit upsert returned no count");
  return count;
}

// ---------------------------------------------------------------------------
// In-memory fallback (per instance; contact form only)

const memoryHits = new Map<string, { count: number; resetAt: number }>();

export function hitMemory(key: string, rule: RateLimitRule, now: number): boolean {
  const entry = memoryHits.get(key);
  if (!entry || now >= entry.resetAt) {
    memoryHits.set(key, { count: 1, resetAt: now + rule.windowMs });
    return rule.limit >= 1;
  }
  entry.count += 1;
  return entry.count <= rule.limit;
}

/** Test helper: clears the in-memory fallback. */
export function resetMemoryLimiter(): void {
  memoryHits.clear();
}

// ---------------------------------------------------------------------------
// Policies

export async function checkRateLimit(
  key: string,
  rule: RateLimitRule,
  policy: "fail-open" | "fail-closed",
  now: number = Date.now(),
): Promise<RateLimitResult> {
  if (isDatabaseConfigured()) {
    try {
      const count = await hitDatabase(key, rule, now);
      return { allowed: count <= rule.limit, source: "database" };
    } catch (error) {
      console.error(`[rate-limit] Database check failed (${policy}).`, describeError(error));
    }
  } else if (policy === "fail-open") {
    console.warn("[rate-limit] DATABASE_URL not set; using the in-memory limiter.");
  }

  if (policy === "fail-closed") return { allowed: false, source: "unavailable" };
  return { allowed: hitMemory(key, rule, now), source: "memory" };
}

/** HMAC-SHA256 of the IP, keyed with a secret derived from AUTH_SECRET. If
 *  AUTH_SECRET is missing, a fixed key is used: the value is still not the raw
 *  IP, but it is easier to reverse, so AUTH_SECRET should always be set. */
export function hashIp(ip: string, secret: string | undefined = process.env.AUTH_SECRET): string {
  const key = createHmac("sha256", secret || "no-auth-secret")
    .update("rate-limit-ip-v1")
    .digest();
  return createHmac("sha256", key).update(ip).digest("hex");
}

/** Contact form: 3 messages per 10 minutes per IP. Fails open. */
export async function checkContactRateLimit(ip: string): Promise<RateLimitResult> {
  return checkRateLimit(`contact:${hashIp(ip)}`, CONTACT_RULE, "fail-open");
}

/** Admin writes (About save/restore, later CV uploads): 20 per 10 minutes per
 *  admin account. Fails closed. */
export async function checkAdminRateLimit(
  action: string,
  githubId: number,
): Promise<RateLimitResult> {
  return checkRateLimit(`admin:${action}:${githubId}`, ADMIN_WRITE_RULE, "fail-closed");
}
