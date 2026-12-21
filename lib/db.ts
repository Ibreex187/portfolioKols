// The single Prisma client for the app, connected to Neon through the
// WebSocket-pooled driver adapter (supports interactive transactions).
//
// "server-only" makes the build fail if this module is ever imported from a
// Client Component, so the connection string can never reach the browser.
import "server-only";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/lib/generated/prisma/client";

// Node 26 has a global WebSocket, so the Neon driver needs no `ws` package.

/** True when a database URL is configured. Public pages use this to fall
 *  back to the static content in content/ instead of throwing, e.g. in
 *  local development before Neon is set up, or in CI. */
export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add Neon's pooled connection string to .env.local (see README).",
    );
  }
  return new PrismaClient({ adapter: new PrismaNeon({ connectionString }) });
}

// Reuse one client across hot reloads in development; otherwise every edit
// would open a new connection pool.
const globalForDb = globalThis as unknown as { prisma?: PrismaClient };

/** Returns the shared Prisma client, creating it on first use. It is created
 *  lazily so importing this module never fails when DATABASE_URL is unset,
 *  for example during `next build` in CI. */
export function getDb(): PrismaClient {
  globalForDb.prisma ??= createClient();
  return globalForDb.prisma;
}
