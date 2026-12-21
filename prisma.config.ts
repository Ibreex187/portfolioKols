// Prisma CLI configuration (Prisma 7). Used by `prisma generate`,
// `prisma migrate` and `prisma studio`; the running app never loads this file.
import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Prisma 7 no longer reads .env files itself. Locally, Next.js keeps secrets
// in .env.local, so load it with Node's built-in loader (no dotenv needed).
// On Vercel and in CI the variables are already in process.env, and the
// file does not exist.
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Migrations need a direct (unpooled) connection: Neon's pooler runs
    // PgBouncer in transaction mode, which breaks the session-level locks
    // `prisma migrate` takes. `prisma generate` needs no URL at all, so this
    // may be undefined in CI and during `npm install`.
    // `||`, not `??`: an empty DATABASE_URL_UNPOOLED= line must also fall back.
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
  },
});
