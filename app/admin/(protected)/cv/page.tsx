// /admin/cv: upload CV versions, choose which one /cv.pdf serves, preview and
// delete old ones.
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/admin/auth";
import { listCvHistory, type CvHistoryEntry } from "@/lib/admin/cv";
import { formatBytes } from "@/lib/cv/pdf";
import { isBlobConfigured } from "@/lib/cv/storage";
import { isDatabaseConfigured } from "@/lib/db";
import { AdminStatusProvider } from "@/components/admin/AdminStatus";
import { CvUploader } from "@/components/admin/CvUploader";
import { CvVersionActions } from "@/components/admin/CvVersionActions";
import { describeError } from "@/lib/log";

export const metadata: Metadata = { title: "CV" };

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/London",
});

function Heading() {
  return (
    <div>
      <p className="text-sm">
        <Link href="/admin" className="text-accent underline underline-offset-2">
          Admin
        </Link>{" "}
        <span className="text-muted-foreground">/ CV</span>
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">CV</h1>
    </div>
  );
}

export default async function AdminCvPage() {
  await requireAdmin();

  if (!isDatabaseConfigured() || !isBlobConfigured()) {
    return (
      <div className="flex flex-col gap-4">
        <Heading />
        <p className="text-foreground/80">
          DATABASE_URL or BLOB_READ_WRITE_TOKEN isn&rsquo;t set, so CV management is unavailable.
          /cv.pdf is serving the committed fallback (public/cv-fallback.pdf).
        </p>
      </div>
    );
  }

  let history: CvHistoryEntry[];
  try {
    history = await listCvHistory();
  } catch (error) {
    console.error("[admin/cv] Database read failed.", describeError(error));
    return (
      <div className="flex flex-col gap-4">
        <Heading />
        <p role="alert" className="text-red-600 dark:text-red-400">
          The database didn&rsquo;t respond, so CV management is unavailable right now. /cv.pdf is
          unaffected. Try again in a minute.
        </p>
      </div>
    );
  }
  const live = history.find((v) => v.isLive);

  return (
    <div className="flex flex-col gap-10">
      <div>
        <Heading />
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {live
            ? `/cv.pdf is serving "${live.originalName}".`
            : "No version is live yet, so /cv.pdf is serving the committed fallback (public/cv-fallback.pdf)."}{" "}
          <a href="/cv.pdf" target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
            Open /cv.pdf
          </a>
        </p>
      </div>

      <AdminStatusProvider>
        <CvUploader />

        <section aria-labelledby="cv-history-heading" className="flex flex-col gap-4">
          <h2 id="cv-history-heading" className="text-xl font-semibold text-foreground">
            History
          </h2>
          {history.length === 0 ? (
            <p className="text-muted-foreground">No versions uploaded yet.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-md border border-border">
              {history.map((version) => (
                <li key={version.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="text-sm">
                    <p className="font-medium text-foreground">{version.originalName}</p>
                    <p className="text-muted-foreground">
                      {formatBytes(version.sizeBytes)} · uploaded {dateFormat.format(version.createdAt)} by @
                      {version.uploadedBy}
                      {version.activatedAt && !version.isLive && ` · last live ${dateFormat.format(version.activatedAt)}`}
                    </p>
                    <a
                      href={`/admin/cv/${version.id}/preview`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-accent underline underline-offset-2"
                    >
                      Preview
                    </a>
                  </div>
                  {version.isLive ? (
                    <span className="rounded-md bg-muted px-3 py-1.5 text-sm font-medium text-foreground">Live</span>
                  ) : (
                    <CvVersionActions id={version.id} name={version.originalName} />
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
