// /admin/sign-in: the only admin page reachable without a session. It also
// serves as Auth.js's error page (pages.error in auth.ts), so a refused
// sign-in comes back here with ?error=AccessDenied.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signInWithGitHub } from "@/app/admin/auth-actions";
import { getAdmin } from "@/lib/admin/auth";

export const metadata: Metadata = { title: "Sign in" };

// Only known codes are shown; the raw query value is never echoed.
const ERROR_MESSAGES: Record<string, string> = {
  AccessDenied: "This GitHub account isn't allowed to use the admin area.",
  Configuration: "Sign-in isn't configured correctly on the server.",
};
const GENERIC_ERROR = "Sign-in failed. Please try again.";

export default async function AdminSignInPage({
  searchParams,
}: PageProps<"/admin/sign-in">) {
  // Already signed in as the admin: skip straight to the dashboard.
  if (await getAdmin()) redirect("/admin");

  const { error } = await searchParams;
  const code = typeof error === "string" ? error : undefined;
  const message = code ? (ERROR_MESSAGES[code] ?? GENERIC_ERROR) : null;

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">
        Admin sign-in
      </h1>

      {message && (
        <p
          role="alert"
          className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-foreground"
        >
          {message}
        </p>
      )}

      <form action={signInWithGitHub}>
        <button
          type="submit"
          className="inline-flex w-full items-center justify-center rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-accent-foreground transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Sign in with GitHub
        </button>
      </form>
    </div>
  );
}
