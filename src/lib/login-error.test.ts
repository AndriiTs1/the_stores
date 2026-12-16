import { describe, expect, it } from "vitest";
import { classifyLoginFailure } from "./login-error";
import { getAuthMessages } from "./i18n-auth";

function response(status: number, retryAfter?: string) {
  const headers = new Headers();

  if (retryAfter !== undefined) {
    headers.set("x-retry-after", retryAfter);
  }

  return { status, headers };
}

describe("classifyLoginFailure", () => {
  it("classifies invalid credentials", () => {
    expect(classifyLoginFailure(response(401))).toEqual({
      kind: "incorrectCredentials",
    });
  });

  it("classifies unverified email by structured code", () => {
    expect(
      classifyLoginFailure(response(403), "EMAIL_NOT_VERIFIED"),
    ).toEqual({ kind: "emailNotVerified" });
  });

  it("does not treat unknown 403 as incorrect credentials", () => {
    expect(classifyLoginFailure(response(403))).toEqual({
      kind: "unexpectedError",
    });
  });

  it("does not trust the error code with another status", () => {
    expect(
      classifyLoginFailure(response(401), "EMAIL_NOT_VERIFIED"),
    ).toEqual({ kind: "incorrectCredentials" });
  });

  it("classifies invalid input", () => {
    expect(classifyLoginFailure(response(400))).toEqual({
      kind: "invalidCredentials",
    });

    expect(classifyLoginFailure(response(422))).toEqual({
      kind: "invalidCredentials",
    });
  });

  it("preserves retry information", () => {
    expect(classifyLoginFailure(response(429, "30"))).toEqual({
      kind: "rateLimited",
      retryAfterSeconds: 30,
    });
  });

  it("rejects invalid retry values", () => {
    for (const value of ["0", "-1", "abc", "1.5", ""]) {
      expect(
        classifyLoginFailure(response(429, value)),
      ).toEqual({
        kind: "rateLimited",
        retryAfterSeconds: null,
      });
    }
  });

  it("classifies server errors", () => {
    expect(classifyLoginFailure(response(500))).toEqual({
      kind: "serviceUnavailable",
    });

    expect(classifyLoginFailure(response(503))).toEqual({
      kind: "serviceUnavailable",
    });
  });

  it("handles unexpected statuses", () => {
    expect(classifyLoginFailure(response(404))).toEqual({
      kind: "unexpectedError",
    });
  });
});

describe("authentication translations", () => {
  it.each(["de", "fr", "it", "en"] as const)(
    "%s has a dedicated email verification message",
    (locale) => {
      expect(
        getAuthMessages(locale).emailNotVerified.trim().length,
      ).toBeGreaterThan(10);
    },
  );
});
