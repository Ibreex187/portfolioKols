"use client";
// Uploads a CV straight from the browser to the private Blob store. Step 1
// gets a token from /admin/cv/upload and uploads; step 2 asks the server to
// check and record it (registerCvUpload). The browser checks below only give
// quick feedback; the server re-checks everything on the stored file.
import { useRef, useState, useTransition } from "react";
import { upload } from "@vercel/blob/client";
import { registerCvUpload, type CvActionState } from "@/app/admin/(protected)/cv/actions";
import { CV_CONTENT_TYPE, CV_MAX_BYTES, cvPathnameForFile } from "@/lib/cv/pdf";

const buttonClasses =
  "inline-flex items-center justify-center rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-accent-foreground transition-colors hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function CvUploader() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<CvActionState>({ status: "idle" });
  const [pending, startTransition] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = inputRef.current?.files?.[0];
    if (!file) return setState({ status: "error", message: "Choose a PDF first." });
    if (file.type !== CV_CONTENT_TYPE && !/\.pdf$/i.test(file.name)) {
      return setState({ status: "error", message: "Only PDF files are accepted." });
    }
    if (file.size > CV_MAX_BYTES) return setState({ status: "error", message: "The file is larger than 5 MB." });

    startTransition(async () => {
      setState({ status: "idle", message: "Uploading…" });
      try {
        const blob = await upload(cvPathnameForFile(file.name), file, {
          access: "private",
          handleUploadUrl: "/admin/cv/upload",
          contentType: CV_CONTENT_TYPE,
        });
        setState({ status: "idle", message: "Checking the file…" });
        const result = await registerCvUpload({ pathname: blob.pathname, originalName: file.name });
        setState(result);
        if (result.status === "success" && inputRef.current) inputRef.current.value = "";
      } catch (error) {
        console.error(error);
        setState({
          status: "error",
          message:
            error instanceof Error && error.message
              ? `Upload failed: ${error.message}`
              : "Upload failed. Please try again.",
        });
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-md border border-border p-4">
      <div>
        <label htmlFor="cv-file" className="block text-sm font-medium text-foreground">
          New CV <span className="text-muted-foreground">(PDF, max 5 MB)</span>
        </label>
        <input
          ref={inputRef}
          id="cv-file"
          name="file"
          type="file"
          accept="application/pdf,.pdf"
          className="mt-1 block w-full text-sm text-foreground file:mr-3 file:rounded-md file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-sm file:text-foreground"
        />
      </div>
      {state.message && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={
            state.status === "error"
              ? "text-sm text-red-600 dark:text-red-400"
              : state.status === "success"
                ? "rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground"
                : "text-sm text-muted-foreground"
          }
        >
          {state.message}
        </p>
      )}
      <div>
        <button type="submit" disabled={pending} className={buttonClasses}>
          {pending ? "Uploading…" : "Upload"}
        </button>
      </div>
    </form>
  );
}
