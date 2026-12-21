// Adds the GitHub identity fields set in auth.ts callbacks to Auth.js's types.
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      githubId?: number;
      githubLogin?: string;
    } & DefaultSession["user"];
  }
}

// next-auth/jwt re-exports this module, so the augmentation must target it.
declare module "@auth/core/jwt" {
  interface JWT {
    githubId?: number;
    githubLogin?: string;
  }
}
