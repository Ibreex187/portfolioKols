import { describe, expect, it } from "vitest";
import { ADMIN_GITHUB_LOGIN, isAllowedAdmin, parseAdminGitHubId } from "@/lib/admin/allowlist";

const ID = "12345678";

describe("parseAdminGitHubId", () => {
  it("accepts a positive integer, with surrounding whitespace", () => {
    expect(parseAdminGitHubId("12345678")).toBe(12345678);
    expect(parseAdminGitHubId(" 42\n")).toBe(42);
  });

  it.each([undefined, "", "   ", "0", "-5", "12.5", "1e6", "abc", "123abc", "0x10", "99999999999999999999"])(
    "rejects %j",
    (raw) => {
      expect(parseAdminGitHubId(raw)).toBeNull();
    },
  );
});

describe("isAllowedAdmin", () => {
  it("allows the right numeric ID with the right login", () => {
    expect(isAllowedAdmin({ id: 12345678, login: ADMIN_GITHUB_LOGIN }, ID)).toBe(true);
  });

  it("accepts the ID as a numeric string (e.g. from a JWT)", () => {
    expect(isAllowedAdmin({ id: "12345678", login: ADMIN_GITHUB_LOGIN }, ID)).toBe(true);
  });

  it("compares the login case-insensitively", () => {
    expect(isAllowedAdmin({ id: 12345678, login: ADMIN_GITHUB_LOGIN.toUpperCase() }, ID)).toBe(true);
    expect(isAllowedAdmin({ id: 12345678, login: ADMIN_GITHUB_LOGIN.toLowerCase() }, ID)).toBe(true);
  });

  it("refuses a wrong ID, even with the right login", () => {
    expect(isAllowedAdmin({ id: 87654321, login: ADMIN_GITHUB_LOGIN }, ID)).toBe(false);
    expect(isAllowedAdmin({ id: "12345678x", login: ADMIN_GITHUB_LOGIN }, ID)).toBe(false);
    expect(isAllowedAdmin({ id: null, login: ADMIN_GITHUB_LOGIN }, ID)).toBe(false);
  });

  it("refuses a wrong or missing login, even with the right ID", () => {
    expect(isAllowedAdmin({ id: 12345678, login: "someone-else" }, ID)).toBe(false);
    expect(isAllowedAdmin({ id: 12345678, login: `${ADMIN_GITHUB_LOGIN} ` }, ID)).toBe(false);
    expect(isAllowedAdmin({ id: 12345678, login: undefined }, ID)).toBe(false);
  });

  it.each([undefined, "", "not-a-number", "-1", "0"])(
    "refuses everyone when ADMIN_GITHUB_ID is %j",
    (adminId) => {
      expect(isAllowedAdmin({ id: 12345678, login: ADMIN_GITHUB_LOGIN }, adminId)).toBe(false);
    },
  );

  it("reads ADMIN_GITHUB_ID from the environment by default, failing closed when unset", () => {
    expect(isAllowedAdmin({ id: 12345678, login: ADMIN_GITHUB_LOGIN })).toBe(false);
  });
});
