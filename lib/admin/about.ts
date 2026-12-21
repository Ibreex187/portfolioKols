// Admin data functions for About editing. Every exported function calls
// requireAdmin() itself, so none of them can be used without an admin session,
// whoever calls them. Reads here are uncached: the admin always sees the
// database as it is now.
import "server-only";
import { aboutChapters as fallbackChapters } from "@/content/about";
import { getDb, isDatabaseConfigured } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/auth";
import { findCurrentAboutRow } from "@/lib/about/current";
import { parseAboutContent } from "@/lib/about/schema";
import type { AboutChapter } from "@/lib/types";

export type AboutForEditing = {
  chapters: AboutChapter[];
  /** null when the form is prefilled from content/about.ts. */
  currentVersionId: string | null;
};

export type AboutHistoryEntry = {
  id: string;
  createdBy: string;
  createdAt: Date;
  activatedAt: Date | null;
  isCurrent: boolean;
  /** false if the stored content no longer passes the schema; it can't be restored. */
  isValid: boolean;
};

const HISTORY_LIMIT = 50;

function assertDatabase(): void {
  if (!isDatabaseConfigured()) {
    throw new Error("DATABASE_URL is not set, so About editing is unavailable.");
  }
}

/** The content to prefill the form with: the current version, or
 *  content/about.ts when there are no versions yet. */
export async function getAboutForEditing(): Promise<AboutForEditing> {
  await requireAdmin();
  assertDatabase();
  const row = await findCurrentAboutRow();
  if (row) {
    const parsed = parseAboutContent(row.content);
    if (parsed.success) return { chapters: parsed.chapters, currentVersionId: row.id };
  }
  return { chapters: fallbackChapters, currentVersionId: null };
}

/** The most recent versions, newest first by when they were saved. */
export async function listAboutHistory(): Promise<AboutHistoryEntry[]> {
  await requireAdmin();
  assertDatabase();
  const db = getDb();
  const [rows, current] = await Promise.all([
    db.aboutVersion.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: HISTORY_LIMIT,
    }),
    findCurrentAboutRow(),
  ]);
  return rows.map((row) => ({
    id: row.id,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    activatedAt: row.activatedAt,
    isCurrent: row.id === current?.id,
    isValid: parseAboutContent(row.content).success,
  }));
}

/** Saves validated chapters as a new version and makes it current. */
export async function createAboutVersion(chapters: AboutChapter[]): Promise<string> {
  const admin = await requireAdmin();
  assertDatabase();
  const row = await getDb().aboutVersion.create({
    data: {
      // Plain objects with exactly the three fields (Prisma's JSON input type
      // needs object literals, not the AboutChapter interface).
      content: chapters.map(({ icon, title, body }) => ({ icon, title, body })),
      createdBy: admin.githubLogin,
      activatedAt: new Date(),
    },
    select: { id: true },
  });
  return row.id;
}

export type RestoreOutcome = "restored" | "already-current" | "not-found" | "invalid";

/** Makes an earlier version current by setting its activatedAt to now. One
 *  single-row update, so there is never a moment with no current version. */
export async function restoreAboutVersion(id: string): Promise<RestoreOutcome> {
  await requireAdmin();
  assertDatabase();
  const db = getDb();
  const [row, current] = await Promise.all([
    db.aboutVersion.findUnique({ where: { id } }),
    findCurrentAboutRow(),
  ]);
  if (!row) return "not-found";
  if (row.id === current?.id) return "already-current";
  // Older rows may predate a schema change; never put invalid content live.
  if (!parseAboutContent(row.content).success) return "invalid";

  await db.aboutVersion.update({ where: { id }, data: { activatedAt: new Date() } });
  return "restored";
}
