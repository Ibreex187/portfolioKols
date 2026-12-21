// /admin/about: edit the About page and restore earlier versions.
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { getAboutForEditing, listAboutHistory } from "@/lib/admin/about";
import { isDatabaseConfigured } from "@/lib/db";
import { AboutForm } from "@/components/admin/AboutForm";
import { AdminStatusProvider } from "@/components/admin/AdminStatus";
import { RestoreVersionButton } from "@/components/admin/RestoreVersionButton";
import { describeError } from "@/lib/log";

export const metadata: Metadata = { title: "About" };

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/London",
});

export default async function AdminAboutPage() {
  await requireAdmin();

  if (!isDatabaseConfigured()) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">About</h1>
        <p className="text-foreground/80">
          DATABASE_URL isn&rsquo;t set, so About editing is unavailable. The public page is
          showing content/about.ts.
        </p>
      </div>
    );
  }

  let current, history;
  try {
    [current, history] = await Promise.all([getAboutForEditing(), listAboutHistory()]);
  } catch (error) {
    console.error("[admin/about] Database read failed.", describeError(error));
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground">About</h1>
        <p role="alert" className="text-red-600 dark:text-red-400">
          The database didn&rsquo;t respond, so About editing is unavailable right now. The
          public page is unaffected. Try again in a minute.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-10">
      <div>
        <p className="text-sm">
          <Link href="/admin" className="text-accent underline underline-offset-2">
            Admin
          </Link>{" "}
          <span className="text-muted-foreground">/ About</span>
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">About</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {current.currentVersionId
            ? "Editing the live version. Saving creates a new version and makes it live straight away."
            : "No saved versions yet: the form is filled from content/about.ts, which the public page is showing."}{" "}
          <Link href="/about" className="text-accent underline underline-offset-2">
            View the public page
          </Link>
        </p>
      </div>

      <AdminStatusProvider>
        <AboutForm initial={current.chapters} versionId={current.currentVersionId} />

        <section aria-labelledby="history-heading" className="flex flex-col gap-4">
          <h2 id="history-heading" className="text-xl font-semibold text-foreground">
            History
          </h2>
          {history.length === 0 ? (
            <p className="text-muted-foreground">No versions saved yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
              {history.map((version) => (
                <li key={version.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="text-sm">
                    <p className="text-foreground">
                      Saved {dateFormat.format(version.createdAt)} by @{version.createdBy}
                    </p>
                    {/* createdAt comes from the database clock and activatedAt from
                        the app's, so only a gap of over a minute means a restore. */}
                    {version.activatedAt &&
                      Math.abs(version.activatedAt.getTime() - version.createdAt.getTime()) > 60_000 && (
                        <p className="text-muted-foreground">
                          Last made live {dateFormat.format(version.activatedAt)}
                        </p>
                      )}
                  </div>
                  {version.isCurrent ? (
                    <span className="rounded-md bg-muted px-3 py-1.5 text-sm font-medium text-foreground">
                      Live
                    </span>
                  ) : version.isValid ? (
                    <RestoreVersionButton id={version.id} />
                  ) : (
                    <span className="text-sm text-muted-foreground">Can&rsquo;t restore (invalid)</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </AdminStatusProvider>
    </div>
  );
}
