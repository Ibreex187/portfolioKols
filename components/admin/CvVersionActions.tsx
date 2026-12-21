"use client";
// "Make live" and "Delete" for one non-live CV version. Delete asks for
// confirmation first, because it removes the file for good.
import { useActionState } from "react";
import { deleteCv, makeCvLive, type CvActionState } from "@/app/admin/(protected)/cv/actions";

const secondaryButton =
  "inline-flex items-center justify-center rounded-md border border-border px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

function Message({ state }: { state: CvActionState }) {
  if (!state.message) return null;
  return (
    <span
      role={state.status === "error" ? "alert" : "status"}
      className={state.status === "error" ? "text-sm text-red-600 dark:text-red-400" : "text-sm text-muted-foreground"}
    >
      {state.message}
    </span>
  );
}

export function CvVersionActions({ id, name }: { id: string; name: string }) {
  const [liveState, liveAction, livePending] = useActionState(makeCvLive, { status: "idle" } as CvActionState);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteCv, { status: "idle" } as CvActionState);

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
      <Message state={liveState} />
      <Message state={deleteState} />
    </div>
  );
}
