// Auth.js (next-auth v5) configuration for the admin area.
//
// - GitHub OAuth is the only provider. Sessions are JWTs in an encrypted
//   cookie; there is no database adapter and no user table.
// - Only the allowlisted GitHub account can finish signing in (signIn callback).
// - This file is also imported by proxy.ts, so it must not import
//   "server-only" or the database.
//
// Only call auth() under /admin and /api/auth, never from public pages:
// keeping auth code there guarantees public visitors never receive a cookie.
import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { isAllowedAdmin } from "@/lib/admin/allowlist";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    // Reads AUTH_GITHUB_ID and AUTH_GITHUB_SECRET from the environment.
    // "read:user" is the smallest scope that returns the numeric ID and login;
    // no email or repository access is requested.
    GitHub({ authorization: { params: { scope: "read:user" } } }),
  ],
  session: {
    strategy: "jwt",
    // An admin session lasts at most 8 hours, then GitHub sign-in is needed again.
    maxAge: 8 * 60 * 60,
  },
  pages: {
    signIn: "/admin/sign-in",
    // A refused sign-in lands on /admin/sign-in?error=AccessDenied.
    error: "/admin/sign-in",
  },
  callbacks: {
    // Runs after GitHub returns. Returning false aborts sign-in, so no session
    // cookie is ever issued to anyone but the allowlisted account.
    signIn({ account, profile }) {
      if (account?.provider !== "github" || !profile) return false;
      return isAllowedAdmin({
        id: profile.id as number | string | undefined,
        login: profile.login as string | undefined,
      });
    },
    // Copy the GitHub identity into the token at sign-in (profile is only
    // present then). Later requests reuse the token as is.
    jwt({ token, profile }) {
      if (profile) {
        token.githubId = Number(profile.id);
        token.githubLogin = String(profile.login);
      }
      return token;
    },
    // Expose the identity to auth(); lib/admin/auth.ts re-checks it.
    session({ session, token }) {
      session.user.githubId = token.githubId;
      session.user.githubLogin = token.githubLogin;
      return session;
    },
  },
});
