import { describe, expect, it } from "vitest";

import {
  CHECKOUT_KEY_TTL,
  createCheckoutIdentity,
  verifyCheckoutIdentity,
} from "./checkout-identity";

const secret = "a".repeat(64);
const now = 1_800_000_000;

const create = () =>
  createCheckoutIdentity("store-1", "owner-1", secret, now);

const verify = (
  token: string | undefined,
  store = "store-1",
  owner = "owner-1",
  key = secret,
  time = now,
) => verifyCheckoutIdentity(token, store, owner, key, time);

describe("Checkout identity", () => {
  it("verifies a valid identity", () => {
    const token = create();

    expect(verify(token)).toBe(token.split(".")[0]);
  });

  it("returns the same key for repeated requests", () => {
    const token = create();

    expect(verify(token)).toBe(verify(token));
    expect(verify(token)).not.toBeNull();
  });

  it("creates independent checkout identities", () => {
    expect(verify(create())).not.toBe(verify(create()));
  });

  it("rejects another store", () => {
    expect(verify(create(), "store-2")).toBeNull();
  });

  it("rejects another checkout owner", () => {
    expect(verify(create(), "store-1", "owner-2")).toBeNull();
  });

  it("rejects another signing secret", () => {
    expect(
      verify(create(), "store-1", "owner-1", "b".repeat(64)),
    ).toBeNull();
  });

  it("rejects an expired identity", () => {
    expect(
      verify(
        create(),
        "store-1",
        "owner-1",
        secret,
        now + CHECKOUT_KEY_TTL,
      ),
    ).toBeNull();
  });

  it("accepts an identity before expiration", () => {
    expect(
      verify(
        create(),
        "store-1",
        "owner-1",
        secret,
        now + CHECKOUT_KEY_TTL - 1,
      ),
    ).not.toBeNull();
  });

  it("rejects an identity issued in the future", () => {
    const token = createCheckoutIdentity(
      "store-1", "owner-1", secret, now + 60,
    );

    expect(verify(token)).toBeNull();
  });

  it("rejects a modified signature", () => {
    const token = create();
    const last = token.at(-1);

    expect(
      verify(token.slice(0, -1) + (last === "A" ? "B" : "A")),
    ).toBeNull();
  });

  it("rejects a modified checkout key", () => {
    const token = create();
    const anotherKey = create().split(".")[0];

    expect(
      verify([anotherKey, ...token.split(".").slice(1)].join(".")),
    ).toBeNull();
  });

  it.each([
    undefined,
    "",
    "invalid",
    "x".repeat(101),
    "abc.123.invalid",
  ])("rejects malformed identity %s", token => {
    expect(verify(token)).toBeNull();
  });

  it("rejects a weak signing secret", () => {
    expect(() =>
      createCheckoutIdentity(
        "store-1", "owner-1", "weak", now,
      ),
    ).toThrow("CHECKOUT_IDENTITY_NOT_CONFIGURED");
  });

  it("rejects an empty store scope", () => {
    expect(() =>
      createCheckoutIdentity("", "owner-1", secret, now),
    ).toThrow("INVALID_CHECKOUT_SCOPE");
  });

  it("rejects an empty owner scope", () => {
    expect(() =>
      createCheckoutIdentity("store-1", "", secret, now),
    ).toThrow("INVALID_CHECKOUT_SCOPE");
  });

  it("does not expose the owner or store identifier", () => {
    const token = create();

    expect(token).not.toContain("store-1");
    expect(token).not.toContain("owner-1");
  });
});
