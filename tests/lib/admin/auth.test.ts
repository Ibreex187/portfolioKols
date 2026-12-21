import { beforeEach, describe, expect, it, vi } from "vitest";
import { ADMIN_GITHUB_LOGIN } from "@/lib/admin/allowlist";

// Auth.js is mocked: auth() returns whatever session the test sets.
const session = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/auth", () => ({ auth: async () => session.current }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  },
}));

import { requireAdmin, requireAdminApi } from "@/lib/admin/auth";

beforeEach(() => {
  session.current = null;
  vi.stubEnv("ADMIN_GITHUB_ID", "12345678");
});

describe("requireAdminApi", () => {
  it("returns a 401 JSON response without a session", async () => {
    const result = await requireAdminApi();
    expect(result).toBeInstanceOf(Response);
    const response = result as Response;
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("returns 401 for a session that isn't the allowlisted admin", async () => {
    session.current = { user: { githubId: 999, githubLogin: ADMIN_GITHUB_LOGIN } };
    expect(((await requireAdminApi()) as Response).status).toBe(401);

    session.current = { user: { githubId: 12345678, githubLogin: "someone-else" } };
    expect(((await requireAdminApi()) as Response).status).toBe(401);
  });

  it("returns 401 for the right account once ADMIN_GITHUB_ID is unset", async () => {
    session.current = { user: { githubId: 12345678, githubLogin: ADMIN_GITHUB_LOGIN } };
    vi.stubEnv("ADMIN_GITHUB_ID", "");
    expect(((await requireAdminApi()) as Response).status).toBe(401);
  });

  it("returns the admin for the allowlisted account", async () => {
    session.current = { user: { githubId: 12345678, githubLogin: ADMIN_GITHUB_LOGIN } };
    expect(await requireAdminApi()).toEqual({ githubId: 12345678, githubLogin: ADMIN_GITHUB_LOGIN });
  });
});

describe("requireAdmin", () => {
  it("redirects to the sign-in page without a session", async () => {
    await expect(requireAdmin()).rejects.toMatchObject({ url: "/admin/sign-in" });
  });
});
