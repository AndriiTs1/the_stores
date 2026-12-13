import { describe, expect, it } from "vitest";
import { createCheckoutFingerprint } from "./checkout-fingerprint";

const secret = "a".repeat(64);

function input() {
  return {
    storeId: "store-1",
    currency: "CHF",
    locale: "en",
    mode: "stripe",
    email: "customer@example.com",
    address: {
      name: "Test Customer",
      country: "CH",
      zip: "6900",
    },
    items: [{
      variantId: "variant-1",
      quantity: 1,
      unitPrice: 10000,
    }],
    shipping: 900,
    total: 10900,
  };
}

const fingerprint = (value = input()) =>
  createCheckoutFingerprint(value, secret);

describe("Checkout fingerprint", () => {
  it("is stable across repeated requests", () => {
    expect(fingerprint()).toBe(fingerprint());
  });

  it("is independent of object property order", () => {
    const first = { a: 1, b: { x: 2, y: 3 } };
    const second = { b: { y: 3, x: 2 }, a: 1 };

    expect(
      createCheckoutFingerprint(first, secret),
    ).toBe(
      createCheckoutFingerprint(second, secret),
    );
  });

  it("detects another store", () => {
    expect(fingerprint({
      ...input(), storeId: "store-2",
    })).not.toBe(fingerprint());
  });

  it("detects another currency", () => {
    expect(fingerprint({
      ...input(), currency: "EUR",
    })).not.toBe(fingerprint());
  });

  it("detects another payment mode", () => {
    expect(fingerprint({
      ...input(), mode: "test",
    })).not.toBe(fingerprint());
  });

  it("detects changed customer data", () => {
    expect(fingerprint({
      ...input(), email: "other@example.com",
    })).not.toBe(fingerprint());
  });

  it("detects a changed delivery address", () => {
    const changed = input();
    changed.address.zip = "8000";

    expect(fingerprint(changed)).not.toBe(fingerprint());
  });

  it("detects another product variant", () => {
    const changed = input();
    changed.items[0].variantId = "variant-2";

    expect(fingerprint(changed)).not.toBe(fingerprint());
  });

  it("detects changed quantity", () => {
    const changed = input();
    changed.items[0].quantity = 2;

    expect(fingerprint(changed)).not.toBe(fingerprint());
  });

  it("detects changed price", () => {
    const changed = input();
    changed.items[0].unitPrice = 9000;

    expect(fingerprint(changed)).not.toBe(fingerprint());
  });

  it("detects changed shipping cost", () => {
    expect(fingerprint({
      ...input(), shipping: 0,
    })).not.toBe(fingerprint());
  });

  it("detects changed total", () => {
    expect(fingerprint({
      ...input(), total: 10000,
    })).not.toBe(fingerprint());
  });

  it("detects changed locale", () => {
    expect(fingerprint({
      ...input(), locale: "de",
    })).not.toBe(fingerprint());
  });

  it("preserves array ordering", () => {
    expect(
      createCheckoutFingerprint([1, 2], secret),
    ).not.toBe(
      createCheckoutFingerprint([2, 1], secret),
    );
  });

  it("uses a separate signing secret", () => {
    expect(
      createCheckoutFingerprint(input(), "b".repeat(64)),
    ).not.toBe(fingerprint());
  });

  it("does not expose personal data", () => {
    expect(fingerprint()).toMatch(/^[a-f0-9]{64}$/);
    expect(fingerprint()).not.toContain(input().email);
  });

  it("rejects weak secrets", () => {
    expect(() =>
      createCheckoutFingerprint(input(), "weak"),
    ).toThrow("CHECKOUT_FINGERPRINT_NOT_CONFIGURED");
  });

  it.each([NaN, Infinity, -Infinity])(
    "rejects non-finite number %s",
    value => {
      expect(() =>
        createCheckoutFingerprint({ value }, secret),
      ).toThrow("INVALID_CHECKOUT_FINGERPRINT_VALUE");
    },
  );
});
