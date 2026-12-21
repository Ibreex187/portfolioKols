// Who may use the admin area. Pure logic with no Next.js or Auth.js imports,
// so it can be unit-tested directly. Used in two places:
//   1. auth.ts signIn callback: rejects everyone else at GitHub sign-in.
//   2. lib/admin/auth.ts getAdmin(): re-checks the session on every admin
//      request, so changing ADMIN_GITHUB_ID locks out old sessions at once.

/** Second check, alongside the numeric ID. GitHub logins can be renamed and
 *  later reused by someone else, so the login alone is never trusted; the
 *  numeric ID is permanent. If this account is ever renamed, update this
 *  value or sign-in will be refused. */
export const ADMIN_GITHUB_LOGIN = "Ibreex187";

export type GitHubIdentity = {
  id: number | string | null | undefined;
  login: string | null | undefined;
};

/** Parses ADMIN_GITHUB_ID. Returns null unless it is a positive integer, so a
 *  missing, empty or malformed value means nobody is an admin (fail closed). */
export function parseAdminGitHubId(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw.trim())) return null;
  const id = Number(raw.trim());
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** True only when both the numeric GitHub ID and the login match. */
export function isAllowedAdmin(
  identity: GitHubIdentity,
  adminGitHubId: string | undefined = process.env.ADMIN_GITHUB_ID,
): boolean {
  const allowedId = parseAdminGitHubId(adminGitHubId);
  if (allowedId === null) return false;

  // GitHub returns the ID as a number; accept a numeric string too (e.g. from
  // a JWT), but nothing else.
  const id =
    typeof identity.id === "number"
      ? identity.id
      : typeof identity.id === "string" && /^\d+$/.test(identity.id)
        ? Number(identity.id)
        : null;
  if (id !== allowedId) return false;

  // GitHub logins are case-insensitive.
  return (
    typeof identity.login === "string" &&
    identity.login.toLowerCase() === ADMIN_GITHUB_LOGIN.toLowerCase()
  );
}
