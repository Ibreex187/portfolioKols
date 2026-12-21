"use client";
// "Make live" and "Delete" for one non-live CV version. Delete asks for
// confirmation first, because it removes the file for good.
//
// Results go to the page's status area (AdminStatus), not into this row: on
// success the row turns into the Live row or disappears, taking anything
// rendered here with it.
import { useActionState } from "react";
import { deleteCv, makeCvLive, type CvActionState } from "@/app/admin/(protected)/cv/actions";
import { useAdminStatus } from "@/components/admin/AdminStatus";

const secondaryButton =
  "inline-flex items-center justify-center rounded-md border border-border px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

const idle: CvActionState = { status: "idle" };

export function CvVersionActions({ id, name }: { id: string; name: string }) {
  const report = useAdminStatus();
  const [, liveAction, livePending] = useActionState(async (prev: CvActionState, formData: FormData) => {
    const result = await makeCvLive(prev, formData);
    report(result);
    return result;
  }, idle);
  const [, deleteAction, deletePending] = useActionState(async (prev: CvActionState, formData: FormData) => {
    const result = await deleteCv(prev, formData);
    report(result);
    return result;
  }, idle);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <form action={liveAction}>
        <input type="hidden" name="id" value={id} />
        <button type="submit" disabled={livePending} className={secondaryButton}>
          {livePending ? "Making live…" : "Make live"}
        </button>
      </form>
      <form
        action={deleteAction}
        onSubmit={(event) => {
          if (!window.confirm(`Delete "${name}"? This removes the file permanently.`)) event.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={id} />
        <button type="submit" disabled={deletePending} className={secondaryButton}>
          {deletePending ? "Deleting…" : "Delete"}
        </button>
      </form>
    </div>
  );
}
