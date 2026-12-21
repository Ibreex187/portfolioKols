"use server";
// Server actions for signing in and out of the admin area.
import { signIn, signOut } from "@/auth";
import { ADMIN_SIGN_IN_PATH, requireAdmin } from "@/lib/admin/auth";

/** Starts GitHub OAuth. This is the one admin action that cannot call
 *  requireAdmin(), because its caller is by definition not signed in yet. It
 *  only redirects to GitHub, and the allowlist is enforced in auth.ts's
 *  signIn callback when GitHub sends the user back. redirectTo is fixed, so
 *  this action can't be used as an open redirect. */
export async function signInWithGitHub(): Promise<void> {
  await signIn("github", { redirectTo: "/admin" });
}

/** Clears the session cookie and returns to the sign-in page. */
export async function signOutOfAdmin(): Promise<void> {
  await requireAdmin();
  await signOut({ redirectTo: ADMIN_SIGN_IN_PATH });
}
