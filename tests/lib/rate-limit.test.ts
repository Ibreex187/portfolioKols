import { beforeEach, describe, expect, it, vi } from "vitest";

// The database is mocked: no test ever opens a connection.
const db = vi.hoisted(() => ({
  configured: false,
  queryRaw: vi.fn(),
  deleteMany: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  isDatabaseConfigured: () => db.configured,
  getDb: () => ({ $queryRaw: db.queryRaw, rateLimit: { deleteMany: db.deleteMany } }),
}));

const {
  ADMIN_WRITE_RULE,
  CONTACT_RULE,
  checkAdminRateLimit,
  checkContactRateLimit,
  checkRateLimit,
  hashIp,
  hitMemory,
  resetMemoryLimiter,
  windowStartFor,
} = await import("@/lib/rate-limit");

const TEN_MIN = 10 * 60 * 1000;

beforeEach(() => {
  resetMemoryLimiter();
  db.configured = false;
  db.queryRaw.mockReset();
  db.deleteMany.mockReset().mockResolvedValue({ count: 0 });
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("window maths", () => {
  it("windowStartFor floors to the start of the fixed window", () => {
    expect(windowStartFor(0, TEN_MIN).getTime()).toBe(0);
    expect(windowStartFor(TEN_MIN - 1, TEN_MIN).getTime()).toBe(0);
    expect(windowStartFor(TEN_MIN, TEN_MIN).getTime()).toBe(TEN_MIN);
    expect(windowStartFor(TEN_MIN * 7 + 12_345, TEN_MIN).getTime()).toBe(TEN_MIN * 7);
  });

  it("sends the window start and its expiry to the database", async () => {
    db.configured = true;
    db.queryRaw.mockResolvedValue([{ count: 1 }]);
    const now = TEN_MIN * 3 + 90_000;
    await checkRateLimit("k", CONTACT_RULE, "fail-open", now);

    // Tagged template call: (strings, key, windowStart, expiresAt).
    const [, key, windowStart, expiresAt] = db.queryRaw.mock.calls[0];
    expect(key).toBe("k");
    expect((windowStart as Date).getTime()).toBe(TEN_MIN * 3);
    expect((expiresAt as Date).getTime()).toBe(TEN_MIN * 4);
    // Expired rows are cleaned up relative to now.
    expect(db.deleteMany).toHaveBeenCalledWith({ where: { expiresAt: { lt: new Date(now) } } });
  });

  it("the memory limiter allows `limit` hits per window, then resets", () => {
    const rule = { limit: 3, windowMs: TEN_MIN };
    expect([1, 2, 3, 4].map(() => hitMemory("ip", rule, 1000))).toEqual([true, true, true, false]);
    expect(hitMemory("ip", rule, 1000 + TEN_MIN - 1)).toBe(false);
    expect(hitMemory("ip", rule, 1000 + TEN_MIN)).toBe(true);
    expect(hitMemory("other", rule, 1000)).toBe(true);
  });
});

describe("database decisions", () => {
  it("allows up to the limit and refuses beyond it", async () => {
    db.configured = true;
    db.queryRaw.mockResolvedValueOnce([{ count: 20 }]).mockResolvedValueOnce([{ count: 21 }]);
    expect(await checkRateLimit("k", ADMIN_WRITE_RULE, "fail-closed")).toEqual({ allowed: true, source: "database" });
    expect(await checkRateLimit("k", ADMIN_WRITE_RULE, "fail-closed")).toEqual({ allowed: false, source: "database" });
  });

  it("a failed cleanup does not change the decision", async () => {
    db.configured = true;
    db.queryRaw.mockResolvedValue([{ count: 1 }]);
    db.deleteMany.mockRejectedValue(new Error("cleanup down"));
    expect(await checkRateLimit("k", ADMIN_WRITE_RULE, "fail-closed")).toEqual({ allowed: true, source: "database" });
  });
});

describe("contact form: fails open", () => {
  it("falls back to the in-memory limiter when the database query fails", async () => {
    db.configured = true;
    db.queryRaw.mockRejectedValue(new Error("connection refused"));
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await checkContactRateLimit("203.0.113.7"));
    expect(results.map((r) => r.source)).toEqual(["memory", "memory", "memory", "memory"]);
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(console.error).toHaveBeenCalled();
  });

  it("falls back to memory when the database is not configured, and logs it", async () => {
    const result = await checkContactRateLimit("203.0.113.7");
    expect(result).toEqual({ allowed: true, source: "memory" });
    expect(db.queryRaw).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalled();
  });

  it("an unreturned count is treated as a failure, not as allowed by the database", async () => {
    db.configured = true;
    db.queryRaw.mockResolvedValue([]);
    expect((await checkContactRateLimit("203.0.113.7")).source).toBe("memory");
  });

  it("stores a hash of the IP, never the raw IP", async () => {
    db.configured = true;
    db.queryRaw.mockResolvedValue([{ count: 1 }]);
    await checkContactRateLimit("203.0.113.7");
    const key = db.queryRaw.mock.calls[0][1] as string;
    expect(key).toMatch(/^contact:[0-9a-f]{64}$/);
    expect(JSON.stringify(db.queryRaw.mock.calls)).not.toContain("203.0.113.7");
  });
});

describe("admin: fails closed", () => {
  it("refuses when the database query fails", async () => {
    db.configured = true;
    db.queryRaw.mockRejectedValue(new Error("timeout"));
    expect(await checkAdminRateLimit("cv", 1)).toEqual({ allowed: false, source: "unavailable" });
  });

  it("refuses when the database is not configured", async () => {
    expect(await checkAdminRateLimit("cv", 1)).toEqual({ allowed: false, source: "unavailable" });
  });

  it("keys by action and GitHub ID", async () => {
    db.configured = true;
    db.queryRaw.mockResolvedValue([{ count: 1 }]);
    await checkAdminRateLimit("about", 12345);
    expect(db.queryRaw.mock.calls[0][1]).toBe("admin:about:12345");
  });
});

describe("hashIp", () => {
  it("is a hex HMAC that differs from the raw IP", () => {
    const hash = hashIp("203.0.113.7", "secret-one");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain("203.0.113.7");
  });

  it("is stable for the same IP and secret", () => {
    expect(hashIp("203.0.113.7", "secret-one")).toBe(hashIp("203.0.113.7", "secret-one"));
  });

  it("depends on the secret and on the IP", () => {
    expect(hashIp("203.0.113.7", "secret-one")).not.toBe(hashIp("203.0.113.7", "secret-two"));
    expect(hashIp("203.0.113.7", "secret-one")).not.toBe(hashIp("203.0.113.8", "secret-one"));
  });

  it("is not a plain SHA-256 of the IP", async () => {
    const { createHash } = await import("node:crypto");
    const plain = createHash("sha256").update("203.0.113.7").digest("hex");
    expect(hashIp("203.0.113.7", "secret-one")).not.toBe(plain);
    expect(hashIp("203.0.113.7", undefined)).not.toBe(plain);
  });

  it("uses AUTH_SECRET from the environment by default", () => {
    vi.stubEnv("AUTH_SECRET", "env-secret");
    expect(hashIp("203.0.113.7")).toBe(hashIp("203.0.113.7", "env-secret"));
  });
});
