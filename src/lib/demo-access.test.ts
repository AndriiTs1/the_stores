import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

import {
  createDemoToken,
  demoAttemptBlocked,
  demoCodeMatches,
  DEMO_SESSION_SECONDS,
  normalizeDemoCode,
  recordDemoFailure,
  resetDemoFailures,
  verifyDemoToken,
} from "./demo-access";

const env = {
  DEMO_ACCESS_CODE: "ABCDE-FGHJK-MNPQR-STUVW",
  BETTER_AUTH_SECRET: "x".repeat(48),
};
const now = 1_800_000_000;

describe("demo access code", () => {
  it("accepts the code regardless of case, spaces and dashes", () => {
    expect(normalizeDemoCode(" abcde fghjk-mnpqr stuvw ")).toBe("ABCDEFGHJKMNPQRSTUVW");
    expect(demoCodeMatches(env, "abcdefghjkmnpqrstuvw")).toBe(true);
  });

  it("refuses a wrong, empty or partial code", () => {
    expect(demoCodeMatches(env, "ABCDE-FGHJK-MNPQR-STUVX")).toBe(false);
    expect(demoCodeMatches(env, "")).toBe(false);
    expect(demoCodeMatches(env, "ABCDE-FGHJK")).toBe(false);
  });

  it("is off without a long code or the signing secret", () => {
    expect(demoCodeMatches({ ...env, DEMO_ACCESS_CODE: undefined }, "")).toBe(false);
    expect(demoCodeMatches({ ...env, DEMO_ACCESS_CODE: "SHORT" }, "SHORT")).toBe(false);
    expect(demoCodeMatches({ ...env, BETTER_AUTH_SECRET: undefined }, env.DEMO_ACCESS_CODE)).toBe(false);
    expect(createDemoToken({ ...env, DEMO_ACCESS_CODE: "" }, now)).toBeNull();
  });
});

describe("demo session token", () => {
  it("is valid for a week and then expires", () => {
    const token = createDemoToken(env, now)!;
    expect(verifyDemoToken(env, token, now)).toBe(true);
    expect(verifyDemoToken(env, token, now + DEMO_SESSION_SECONDS - 1)).toBe(true);
    expect(verifyDemoToken(env, token, now + DEMO_SESSION_SECONDS)).toBe(false);
  });

  it("is revoked by a new access code or a new app secret", () => {
    const token = createDemoToken(env, now)!;
    expect(verifyDemoToken({ ...env, DEMO_ACCESS_CODE: "ZZZZZ-FGHJK-MNPQR-STUVW" }, token, now)).toBe(false);
    expect(verifyDemoToken({ ...env, BETTER_AUTH_SECRET: "y".repeat(48) }, token, now)).toBe(false);
    expect(verifyDemoToken({ ...env, DEMO_ACCESS_CODE: undefined }, token, now)).toBe(false);
  });

  it("refuses a forged, extended or malformed token", () => {
    const token = createDemoToken(env, now)!;
    const [, exp, sig] = token.split(".");
    expect(verifyDemoToken(env, `v1.${Number(exp) + 3600}.${sig}`, now)).toBe(false);
    expect(verifyDemoToken(env, `v1.${exp}.${"A".repeat(43)}`, now)).toBe(false);
    expect(verifyDemoToken(env, `${token}x`, now)).toBe(false);
    expect(verifyDemoToken(env, undefined, now)).toBe(false);
    expect(verifyDemoToken(env, "", now)).toBe(false);
  });
});

describe("demo code brute-force brake", () => {
  beforeEach(() => resetDemoFailures());

  it("blocks an address after 5 wrong codes for 15 minutes", () => {
    for (let i = 0; i < 4; i++) recordDemoFailure("1.1.1.1", 1000);
    expect(demoAttemptBlocked("1.1.1.1", 1000)).toBe(false);
    recordDemoFailure("1.1.1.1", 1000);
    expect(demoAttemptBlocked("1.1.1.1", 1000)).toBe(true);
    expect(demoAttemptBlocked("2.2.2.2", 1000)).toBe(false);
    expect(demoAttemptBlocked("1.1.1.1", 1000 + 15 * 60 * 1000)).toBe(false);
  });

  it("blocks every address after 30 wrong codes on the instance", () => {
    for (let i = 0; i < 30; i++) recordDemoFailure(`10.0.0.${i}`, 1000);
    expect(demoAttemptBlocked("9.9.9.9", 1000)).toBe(true);
  });
});
