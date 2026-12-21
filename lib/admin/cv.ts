// Admin data functions for CV versions. Every exported function calls
// requireAdmin() itself, whoever calls it.
import "server-only";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";
import { requireAdmin, type Admin } from "@/lib/admin/auth";
import { findLiveCvRow } from "@/lib/cv/live";
import { isBlobConfigured } from "@/lib/cv/storage";

export type CvHistoryEntry = {
  id: string;
  originalName: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: Date;
  activatedAt: Date | null;
  isLive: boolean;
};

const HISTORY_LIMIT = 50;

function assertConfigured(): void {
  if (!isDatabaseConfigured() || !isBlobConfigured()) {
    throw new Error("DATABASE_URL or BLOB_READ_WRITE_TOKEN is not set; CV management is unavailable.");
  }
}

export async function listCvHistory(): Promise<CvHistoryEntry[]> {
  await requireAdmin();
  assertConfigured();
  const [rows, live] = await Promise.all([
    getDb().cvVersion.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: HISTORY_LIMIT }),
    findLiveCvRow(),
  ]);
  return rows.map((row) => ({
    id: row.id,
    originalName: row.originalName,
    sizeBytes: row.sizeBytes,
    uploadedBy: row.uploadedBy,
    createdAt: row.createdAt,
    activatedAt: row.activatedAt,
    isLive: row.id === live?.id,
  }));
}

/** For the admin preview route: where a version's blob is. */
export async function getCvVersion(id: string) {
  await requireAdmin();
  assertConfigured();
  return getDb().cvVersion.findUnique({ where: { id } });
}

/** A transaction client, as passed to withCvPathnameLock's callback. */
export type CvTx = Prisma.TransactionClient;

/**
 * Runs `fn` inside a transaction that holds a Postgres advisory lock for this
 * blob pathname. Every code path that records a version for a pathname, or
 * deletes an unrecorded upload, holds this lock. So inside `fn`, a lookup
 * that finds no row for the pathname stays true until the transaction ends.
 * pg_advisory_xact_lock is transaction-scoped, so it works through Neon's
 * pooler (PgBouncer in transaction mode). The lock is released on commit,
 * rollback, or a dropped connection.
 */
export async function withCvPathnameLock<T>(
  blobPathname: string,
  fn: (tx: CvTx, admin: Admin) => Promise<T>,
): Promise<T> {
  const admin = await requireAdmin();
  assertConfigured();
  return getDb().$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`cv-pathname:${blobPathname}`}, 0))`;
      return fn(tx, admin);
    },
    // Reading and hashing up to 5 MB from Blob happens inside the lock.
    { maxWait: 10_000, timeout: 60_000 },
  );
}

export type MakeLiveOutcome = "made-live" | "already-live" | "not-found";

/** Makes a version live by setting activatedAt = now(): one single-row update,
 *  so there is never a moment without a live version. */
export async function makeCvVersionLive(id: string): Promise<MakeLiveOutcome> {
  await requireAdmin();
  assertConfigured();
  const db = getDb();
  const [row, live] = await Promise.all([db.cvVersion.findUnique({ where: { id } }), findLiveCvRow()]);
  if (!row) return "not-found";
  if (row.id === live?.id) return "already-live";
  await db.cvVersion.update({ where: { id }, data: { activatedAt: new Date() } });
  return "made-live";
}

export type DeleteOutcome =
  | { status: "deleted"; blobPathname: string }
  | { status: "is-live" }
  | { status: "not-found" };

/** Deletes a non-live version's row and returns its blob pathname, for the
 *  caller to delete the file. The live version can never be deleted. */
export async function deleteCvVersionRow(id: string): Promise<DeleteOutcome> {
  await requireAdmin();
  assertConfigured();
  // Serializable: Postgres aborts this transaction if a concurrent "make live"
  // touches the rows it read, so the live check can't go stale before delete.
  return getDb().$transaction(async (tx) => {
    const row = await tx.cvVersion.findUnique({ where: { id } });
    if (!row) return { status: "not-found" } as const;
    const live = await tx.cvVersion.findFirst({
      where: { activatedAt: { not: null } },
      orderBy: [{ activatedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    if (live?.id === row.id) return { status: "is-live" } as const;
    await tx.cvVersion.delete({ where: { id } });
    return { status: "deleted", blobPathname: row.blobPathname } as const;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}
