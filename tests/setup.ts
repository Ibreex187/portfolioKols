// Runs before every test file.
import { vi } from "vitest";

// "server-only" throws when imported outside a React Server Components build.
// Tests run server code directly, so replace it with an empty module.
vi.mock("server-only", () => ({}));

// Belt and braces: tests must never reach the real Blob store. Any test that
// needs Blob mocks lib/cv/storage instead; a call that gets here fails loudly.
vi.mock("@vercel/blob", () => {
  const refuse = () => {
    throw new Error("@vercel/blob was called from a test");
  };
  return { get: refuse, del: refuse, head: refuse, list: refuse, put: refuse };
});

// Never let a test pick up real credentials from the environment.
for (const name of [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "BLOB_READ_WRITE_TOKEN",
  "AUTH_SECRET",
  "AUTH_GITHUB_SECRET",
  "CRON_SECRET",
  "RESEND_API_KEY",
  "ADMIN_GITHUB_ID",
]) {
  delete process.env[name];
}
