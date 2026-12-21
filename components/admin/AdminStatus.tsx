"use client";
// Page-level result messages for admin actions (Make live, Delete, Save,
// Restore). A message shown inside a history row disappears when that row
// changes or is removed, which is exactly what a successful action does. So
// the row's action reports its result here instead, and the message lives at
// the top of the page, above the content the action changed.
//
// Messages come only from the server actions' fixed strings, never from the
// URL or other user input. The region is aria-live="polite", so screen
// readers announce each result; the key forces a fresh node per result, so a
// repeated identical message ("Deleted.") is announced again.
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export type AdminStatusMessage = { status: "idle" | "success" | "error"; message?: string };

type Shown = { status: "success" | "error"; message: string; n: number };

const ReportContext = createContext<(result: AdminStatusMessage) => void>(() => {});

/** Returns report(result): shows a non-idle result in the page's status area. */
export function useAdminStatus(): (result: AdminStatusMessage) => void {
  return useContext(ReportContext);
}

export function AdminStatusProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);

  const report = useCallback((result: AdminStatusMessage) => {
    if (result.status === "idle" || !result.message) return;
    const { status, message } = result;
    setShown((previous) => ({ status, message, n: (previous?.n ?? 0) + 1 }));
  }, []);

  return (
    <ReportContext value={report}>
      <div aria-live="polite" aria-atomic="true" className="empty:hidden">
        {shown && (
          <p
            key={shown.n}
            className={
              shown.status === "error"
                ? "flex items-start justify-between gap-4 rounded-md border border-red-600/40 bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
                : "flex items-start justify-between gap-4 rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground"
            }
          >
            <span>{shown.message}</span>
            <button
              type="button"
              onClick={() => setShown(null)}
              className="shrink-0 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              Dismiss
            </button>
          </p>
        )}
      </div>
      {children}
    </ReportContext>
  );
}
