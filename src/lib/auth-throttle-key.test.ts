import { describe, expect, it } from "vitest";
import { createAuthThrottleKey } from "./auth-throttle-key";

const secret = "a".repeat(64);
const email = "customer@example.invalid";

describe("createAuthThrottleKey", () => {
  it("returns a deterministic key", () => {
    expect(createAuthThrottleKey(email, secret))
      .toBe(createAuthThrottleKey(email, secret));
  });

  it("normalizes email case", () => {
    expect(createAuthThrottleKey(email.toUpperCase(), secret))
      .toBe(createAuthThrottleKey(email, secret));
  });

  it("separates different email addresses", () => {
    expect(createAuthThrottleKey(email, secret))
      .not.toBe(createAuthThrottleKey("other@example.invalid", secret));
  });

  it("separates different secrets", () => {
    expect(createAuthThrottleKey(email, secret))
      .not.toBe(createAuthThrottleKey(email, "b".repeat(64)));
  });

  it("returns a SHA-256 hexadecimal digest", () => {
    expect(createAuthThrottleKey(email, secret))
      .toMatch(/^[a-f0-9]{64}$/);
  });

  it("does not expose the email", () => {
    expect(createAuthThrottleKey(email, secret))
      .not.toContain(email);
  });

  it("rejects an empty secret", () => {
    expect(() => createAuthThrottleKey(email, ""))
      .toThrow("AUTH_THROTTLE_NOT_CONFIGURED");
  });

  it("rejects a short secret", () => {
    expect(() => createAuthThrottleKey(email, "short"))
      .toThrow("AUTH_THROTTLE_NOT_CONFIGURED");
  });

  it("rejects an empty email", () => {
    expect(() => createAuthThrottleKey("", secret))
      .toThrow("INVALID_AUTH_THROTTLE_EMAIL");
  });

  it("rejects oversized input", () => {
    expect(() => createAuthThrottleKey("a".repeat(255), secret))
      .toThrow("INVALID_AUTH_THROTTLE_EMAIL");
  });
});
