// The admin authorization guard: the real security boundary for /admin.
//
// proxy.ts only does an optimistic redirect. Next.js layouts don't re-run on
// client navigation, so a layout check alone protects nothing. Every admin
// page, server action, route handler and admin data function must call
// requireAdmin() (or requireAdminApi() in route handlers) itself.
import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { isAllowedAdmin } from "@/lib/admin/allowlist";

export type Admin = {
  githubId: number;
  githubLogin: string;
};

export const ADMIN_SIGN_IN_PATH = "/admin/sign-in";

/** The signed-in admin, or null. Re-checks the allowlist on every request,
 *  so a session for an account that is no longer allowed stops working
 *  immediately. Memoized per request with React's cache(). */
export const getAdmin = cache(async (): Promise<Admin | null> => {
  const session = await auth();
  const githubId = session?.user?.githubId;
  const githubLogin = session?.user?.githubLogin;

  if (
    typeof githubId !== "number" ||
    typeof githubLogin !== "string" ||
    !isAllowedAdmin({ id: githubId, login: githubLogin })
  ) {
    return null;
  }
  return { githubId, githubLogin };
});

/** For layouts, pages, server actions and admin data functions. Returns the
 *  admin, or redirects to the sign-in page (redirect() throws, so nothing after
 *  the call runs for anyone else). */
export async function requireAdmin(): Promise<Admin> {
  const admin = await getAdmin();
  if (!admin) redirect(ADMIN_SIGN_IN_PATH);
  return admin;
}

/** For route handlers, where a redirect to an HTML page is the wrong answer
 *  for an API client. Returns the admin, or a 401 JSON response to return
 *  as is:
 *
 *    const result = await requireAdminApi();
 *    if (result instanceof Response) return result;
 *    const admin = result;
 */
export async function requireAdminApi(): Promise<Admin | Response> {
  const admin = await getAdmin();
  if (!admin) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  return admin;
}
