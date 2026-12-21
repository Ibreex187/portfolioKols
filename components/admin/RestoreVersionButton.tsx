"use client";
// One Restore button per history row, with its own result message.
import { useActionState } from "react";
import { restoreAbout, type RestoreAboutState } from "@/app/admin/(protected)/about/actions";

export function RestoreVersionButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState<RestoreAboutState, FormData>(
    restoreAbout,
    { status: "idle" },
  );

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-md border border-border px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {pending ? "Restoring…" : "Restore"}
      </button>
      {state.message && (
        <span
          role={state.status === "error" ? "alert" : "status"}
          className={
            state.status === "error"
              ? "text-sm text-red-600 dark:text-red-400"
              : "text-sm text-muted-foreground"
          }
        >
          {state.message}
        </span>
      )}
    </form>
  );
}
