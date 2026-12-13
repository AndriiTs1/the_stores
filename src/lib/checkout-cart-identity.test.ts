import { describe, expect, it } from "vitest";
import {
  checkoutCartCookieName,
  checkoutCartCookieOptions,
  createCartIdentity,
  verifyCartIdentity,
  verifyBoundCartIdentity,
} from "./checkout-cart-identity";

const secret = "a".repeat(64);
const now = 1800000000;

describe("Checkout cart identity", () => {
  it("creates a valid signed identity", () => {
    const token = createCartIdentity("s1", secret, now);

    expect(
      verifyCartIdentity(token, "s1", secret, now),
    ).toBe(token.split(".")[0]);
  });

  it("preserves the key on repeated reads", () => {
    const token = createCartIdentity("s1", secret, now);

    expect(
      verifyCartIdentity(token, "s1", secret, now + 60),
    ).toBe(
      verifyCartIdentity(token, "s1", secret, now),
    );
  });

  it("creates independent keys for new attempts", () => {
    expect(
      createCartIdentity("s1", secret, now),
    ).not.toBe(
      createCartIdentity("s1", secret, now),
    );
  });

  it("isolates stores", () => {
    const token = createCartIdentity("s1", secret, now);

    expect(
      verifyCartIdentity(token, "s2", secret, now),
    ).toBeNull();
  });

  it("rejects another signing secret", () => {
    const token = createCartIdentity("s1", secret, now);

    expect(
      verifyCartIdentity(
        token, "s1", "b".repeat(64), now,
      ),
    ).toBeNull();
  });

  it("rejects modified signatures", () => {
    const token = createCartIdentity("s1", secret, now);
    const parts = token.split(".");

    parts[2] =
      (parts[2][0] === "A" ? "B" : "A") +
      parts[2].slice(1);

    expect(
      verifyCartIdentity(
        parts.join("."), "s1", secret, now,
      ),
    ).toBeNull();
  });

  it("rejects expired identities", () => {
    const token = createCartIdentity("s1", secret, now);

    expect(
      verifyCartIdentity(
        token, "s1", secret, now + 86400,
      ),
    ).toBeNull();
  });

  it.each([undefined, "", "invalid"])(
    "rejects invalid identity %s",
    token => {
      expect(
        verifyCartIdentity(token, "s1", secret, now),
      ).toBeNull();
    },
  );

  it("uses independent cookie names per store", () => {
    expect(checkoutCartCookieName("s1"))
      .not.toBe(checkoutCartCookieName("s2"));
  });

  it("protects production cookies", () => {
    expect(checkoutCartCookieOptions(true)).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 86400,
    });
  });

  it("supports local HTTP development", () => {
    expect(
      checkoutCartCookieOptions(false).secure,
    ).toBe(false);
  });

  it("rejects weak signing configuration", () => {
    expect(
      () => createCartIdentity("s1", "weak", now),
    ).toThrow("CHECKOUT_IDENTITY_NOT_CONFIGURED");
  });
});


describe("Browser-bound checkout identity", () => {
  it("accepts the current browser attempt", () => {
    const token = createCartIdentity("s1", secret, now);

    expect(
      verifyBoundCartIdentity(
        token, token, "s1", secret, now,
      ),
    ).toBe(token.split(".")[0]);
  });

  it("rejects a valid token from another browser attempt", () => {
    const first = createCartIdentity("s1", secret, now);
    const second = createCartIdentity("s1", secret, now);

    expect(
      verifyBoundCartIdentity(
        first, second, "s1", secret, now,
      ),
    ).toBeNull();
  });

  it("rejects a missing browser cookie", () => {
    const token = createCartIdentity("s1", secret, now);

    expect(
      verifyBoundCartIdentity(
        token, undefined, "s1", secret, now,
      ),
    ).toBeNull();
  });

  it("rejects a missing submitted identity", () => {
    const token = createCartIdentity("s1", secret, now);

    expect(
      verifyBoundCartIdentity(
        undefined, token, "s1", secret, now,
      ),
    ).toBeNull();
  });

  it("rejects matching but invalid tokens", () => {
    expect(
      verifyBoundCartIdentity(
        "invalid", "invalid", "s1", secret, now,
      ),
    ).toBeNull();
  });

  it("rejects a matching token from another store", () => {
    const token = createCartIdentity("s2", secret, now);

    expect(
      verifyBoundCartIdentity(
        token, token, "s1", secret, now,
      ),
    ).toBeNull();
  });

  it("rejects an expired browser attempt", () => {
    const token = createCartIdentity("s1", secret, now);

    expect(
      verifyBoundCartIdentity(
        token, token, "s1", secret, now + 86400,
      ),
    ).toBeNull();
  });

  it("rejects a stale form after cart identity rotation", () => {
    const previous = createCartIdentity("s1", secret, now);
    const current = createCartIdentity("s1", secret, now + 1);

    expect(
      verifyBoundCartIdentity(
        previous, current, "s1", secret, now + 1,
      ),
    ).toBeNull();
  });
});
