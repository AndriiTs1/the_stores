import { describe, expect, it } from "vitest";
import { createViewBinding, matchesViewBinding } from "./account-view-binding";

const SECRET = "test-secret-at-least-32-characters-long";
const A = "session-of-customer-a";
const B = "session-of-customer-b";

describe("view binding", () => {
  it("matches the session it was made for", () => {
    expect(matchesViewBinding(SECRET, A, createViewBinding(SECRET, A))).toBe(true);
  });

  it("customer A's page does not match customer B's session (and back)", () => {
    expect(matchesViewBinding(SECRET, B, createViewBinding(SECRET, A))).toBe(false);
    expect(matchesViewBinding(SECRET, A, createViewBinding(SECRET, B))).toBe(false);
  });

  it("a new sign-in of the same customer is a new session: no match", () => {
    expect(matchesViewBinding(SECRET, "second-session-of-a", createViewBinding(SECRET, A))).toBe(false);
  });

  it("needs the server secret", () => {
    expect(matchesViewBinding("another-secret-also-32-characters!!", A, createViewBinding(SECRET, A))).toBe(false);
  });

  it("is opaque and differs on every render: no session id, no stable value", () => {
    const one = createViewBinding(SECRET, A);
    const two = createViewBinding(SECRET, A);
    expect(one).not.toBe(two);
    expect(one).not.toContain(A);
    expect(one).toMatch(/^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/);
  });

  it("refuses anything malformed, tampered or missing", () => {
    const good = createViewBinding(SECRET, A);
    const [salt, mac] = good.split(".");
    const flipped = `${salt}.${mac.slice(0, -1)}${mac.endsWith("A") ? "B" : "A"}`;
    for (const value of [flipped, `${salt}x.${mac}`, `${salt}.${mac}.x`, salt, "", ".", null, undefined, 42, {}]) {
      expect(matchesViewBinding(SECRET, A, value), String(value)).toBe(false);
    }
    expect(matchesViewBinding(SECRET, null, good)).toBe(false);
  });
});
