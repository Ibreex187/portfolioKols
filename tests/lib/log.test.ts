import { describe, expect, it, vi } from "vitest";
import { describeError, redact } from "@/lib/log";

describe("describeError", () => {
  it("reads an ErrorEvent's .error through its prototype getters", () => {
    // Like undici's ErrorEvent: message and error are getters, so
    // console.error shows only { type: 'error' }.
    class ErrorEvent extends Event {
      #error: unknown;
      constructor(error: unknown) {
        super("error");
        this.#error = error;
      }
      get error() {
        return this.#error;
      }
      get message() {
        return "";
      }
    }
    const event = new ErrorEvent(new Error("connect ECONNREFUSED"));
    expect(describeError(event)).toBe("ErrorEvent(error): Error: connect ECONNREFUSED");
  });

  it("uses an event's .message when there is no .error", () => {
    expect(describeError({ type: "error", message: "socket hang up" })).toBe("Object(error): socket hang up");
  });

  it("still says something for an event with no detail", () => {
    expect(describeError(new Event("error"))).toBe("Event(error) with no further detail");
  });

  it("includes name, code and the cause chain", () => {
    const root = Object.assign(new Error("getaddrinfo ENOTFOUND db.example"), { code: "ENOTFOUND" });
    const error = new TypeError("fetch failed", { cause: root });
    expect(describeError(error)).toBe(
      "TypeError: fetch failed (cause: Error: getaddrinfo ENOTFOUND db.example [code ENOTFOUND])",
    );
  });

  it("stops following causes after a few levels (and on cycles)", () => {
    const a = new Error("a");
    const b = new Error("b", { cause: a });
    (a as { cause?: unknown }).cause = b;
    expect(describeError(b)).toContain("[…]");
  });

  it("lists the errors of an AggregateError", () => {
    const error = new AggregateError([new Error("one"), new Error("two")], "all failed");
    expect(describeError(error)).toBe("AggregateError: all failed (errors: Error: one; Error: two)");
  });

  it("handles non-Error values", () => {
    expect(describeError("plain")).toBe("plain");
    expect(describeError(undefined)).toBe("undefined");
    expect(describeError(42)).toBe("42");
    expect(describeError({ status: 500 })).toBe('{"status":500}');
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(describeError(circular)).toBe("[object Object]");
  });

  it("never throws, even if a getter does", () => {
    const hostile = new Error("boom");
    Object.defineProperty(hostile, "code", {
      get() {
        throw new Error("nope");
      },
    });
    expect(describeError(hostile)).toBe("Error: boom");
  });

  it("truncates very long output", () => {
    expect(describeError("x".repeat(5000)).length).toBeLessThanOrEqual(1001);
  });

  it("redacts what it returns", () => {
    vi.stubEnv("CRON_SECRET", "cron-secret-value-123");
    const error = new Error("bad header Bearer cron-secret-value-123", {
      cause: new Error("connect to postgresql://neondb_owner:npg_abcDEF123@ep-x.eu-west-2.aws.neon.tech/neondb"),
    });
    const line = describeError(error);
    expect(line).not.toContain("cron-secret-value-123");
    expect(line).not.toContain("npg_abcDEF123");
    expect(line).not.toContain("neondb_owner");
  });
});

describe("redact", () => {
  it("replaces the values of secret environment variables, by name", () => {
    const env = {
      DATABASE_URL: "postgresql://u:supersecretpw@host/db",
      AUTH_SECRET: "auth-secret-aaaaaaaa",
      BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_abc_DEF123",
    };
    const out = redact(`url=${env.DATABASE_URL} secret=${env.AUTH_SECRET} blob=${env.BLOB_READ_WRITE_TOKEN}`, env);
    expect(out).toBe("url=[DATABASE_URL] secret=[AUTH_SECRET] blob=[BLOB_READ_WRITE_TOKEN]");
  });

  it("ignores very short env values instead of wrecking the line", () => {
    expect(redact("error 1 at line 1", { CRON_SECRET: "1" })).toBe("error 1 at line 1");
  });

  it("removes credentials from URLs", () => {
    expect(redact("postgres://user:p%40ss@ep-cool.neon.tech:5432/db", {})).toBe(
      "postgres://[redacted]@ep-cool.neon.tech:5432/db",
    );
    expect(redact("https://token@example.com/x", {})).toBe("https://[redacted]@example.com/x");
  });

  it("removes bearer and basic credentials", () => {
    expect(redact("Authorization: Bearer abc.DEF-123_xyz=", {})).toBe("Authorization: Bearer [redacted]");
    expect(redact("Basic dXNlcjpwYXNz", {})).toBe("Basic [redacted]");
  });

  it("removes known token formats and token query parameters", () => {
    expect(redact("token vercel_blob_rw_StoreId_Secret123 used", {})).toBe("token [redacted-token] used");
    expect(redact("password npg_AbC123xyz", {})).toBe("password [redacted-token]");
    expect(redact("GET /x?token=abc123&page=2&sig=zz", {})).toBe("GET /x?token=[redacted]&page=2&sig=[redacted]");
  });

  it("removes IPv4 and IPv6 addresses", () => {
    expect(redact("connect ECONNREFUSED 127.0.0.1:5432 from 203.0.113.7", {})).toBe(
      "connect ECONNREFUSED [ip]:5432 from [ip]",
    );
    expect(redact("client 2001:0db8:85a3:0000:0000:8a2e:0370:7334 ok", {})).toBe("client [ip] ok");
    expect(redact("listen on ::1 and fe80::1ff:fe23:4567:890a", {})).toBe("listen on [ip] and [ip]");
  });

  it("leaves ordinary text alone", () => {
    const text = "Error: P2002 Unique constraint failed at 09:12:07 on Foo::bar (cv/my-cv.pdf, v16.4.6)";
    expect(redact(text, {})).toBe(text);
  });
});
