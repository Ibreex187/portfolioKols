import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ configured: true, deleteMany: vi.fn() }));
vi.mock("@/lib/db", () => ({
  isDatabaseConfigured: () => db.configured,
  getDb: () => ({ rateLimit: { deleteMany: db.deleteMany } }),
}));

import { GET } from "@/app/api/cron/cleanup/route";

const SECRET = "test-cron-secret-0123456789";
const call = (authorization?: string) =>
  GET(new Request("http://localhost/api/cron/cleanup", { headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  db.configured = true;
  db.deleteMany.mockReset().mockResolvedValue({ count: 3 });
  vi.stubEnv("CRON_SECRET", SECRET);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/cron/cleanup", () => {
  it("refuses a request with no Authorization header", async () => {
    const response = await call();
    expect(response.status).toBe(401);
    expect(db.deleteMany).not.toHaveBeenCalled();
  });

  it.each([`Bearer ${SECRET}x`, `Bearer ${SECRET.slice(0, -1)}`, SECRET, `bearer ${SECRET}`, "Bearer "])(
    "refuses a wrong secret (%j)",
    async (header) => {
      const response = await call(header);
      expect(response.status).toBe(401);
      expect(db.deleteMany).not.toHaveBeenCalled();
    },
  );

  it("refuses every request when CRON_SECRET is unset", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect((await call("Bearer undefined")).status).toBe(401);
    expect(db.deleteMany).not.toHaveBeenCalled();
  });

  it("deletes expired rate-limit rows with the right secret", async () => {
    const before = Date.now();
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, deletedRateLimitRows: 3 });
    expect(response.headers.get("cache-control")).toBe("no-store");

    const where = db.deleteMany.mock.calls[0][0].where;
    expect(where.expiresAt.lt.getTime()).toBeGreaterThanOrEqual(before);
  });

  it("answers 503 when the database is not configured", async () => {
    db.configured = false;
    expect((await call(`Bearer ${SECRET}`)).status).toBe(503);
  });

  it("answers 500 without details when the delete fails", async () => {
    db.deleteMany.mockRejectedValue(new Error("db down"));
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ ok: false });
  });
});
