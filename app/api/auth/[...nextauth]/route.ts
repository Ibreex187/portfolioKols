// Auth.js endpoints: /api/auth/signin, /callback/github, /signout, /session,
// /csrf and so on. Public by necessity, because these routes are how you sign
// in. Every decision about who may sign in is made in auth.ts.
import { handlers } from "@/auth";

export const { GET, POST } = handlers;
