// Next.js 16 Proxy (formerly middleware), limited to /admin by the matcher.
//
// An optimistic check only: it sends visitors without an admin session to the
// sign-in page before any admin code runs, and lets Auth.js refresh the
// session cookie. It is NOT the security boundary. lib/admin/auth.ts
// requireAdmin() is, and it runs in every admin page, action and route.
//
// The matcher keeps Auth.js away from public pages entirely, so public
// visitors never get a cookie.
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isAllowedAdmin } from "@/lib/admin/allowlist";

const SIGN_IN_PATH = "/admin/sign-in";

export default auth((req) => {
  if (req.nextUrl.pathname === SIGN_IN_PATH) return NextResponse.next();

  const user = req.auth?.user;
  const allowed = isAllowedAdmin({
    id: user?.githubId,
    login: user?.githubLogin,
  });
  if (!allowed) {
    return NextResponse.redirect(new URL(SIGN_IN_PATH, req.nextUrl.origin));
  }
  return NextResponse.next();
});

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
