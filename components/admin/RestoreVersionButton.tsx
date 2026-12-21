"use client";
// One Restore button per history row. The result goes to the page's status
// area (AdminStatus): a successful restore turns this row into the Live row,
// which would remove a message rendered here.
import { useActionState } from "react";
import { restoreAbout, type RestoreAboutState } from "@/app/admin/(protected)/about/actions";
import { useAdminStatus } from "@/components/admin/AdminStatus";

export function RestoreVersionButton({ id }: { id: string }) {
  const report = useAdminStatus();
  const [, formAction, pending] = useActionState<RestoreAboutState, FormData>(
    async (prev, formData) => {
      const result = await restoreAbout(prev, formData);
      report(result);
      return result;
    },
    { status: "idle" },
  );

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-md border border-border px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        {pending ? "Restoring…" : "Restore"}
      </button>
    </form>
  );
}
