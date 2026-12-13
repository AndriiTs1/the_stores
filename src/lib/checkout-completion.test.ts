import { describe, expect, it } from "vitest";
import { canCompleteCheckout } from "./checkout-completion";

const order = {
  storeId: "store-1",
  status: "PAID",
  checkoutKey: "attempt-1",
};

describe("Checkout completion protection", () => {
  it.each(["PAID", "FULFILLED"])(
    "allows completion for %s",
    status => {
      expect(canCompleteCheckout(
        { ...order, status },
        "store-1",
        "attempt-1",
      )).toBe(true);
    },
  );

  it.each([
    "PENDING",
    "CANCELLED",
    "REFUNDED",
    "UNKNOWN",
    "",
  ])("rejects status %s", status => {
    expect(canCompleteCheckout(
      { ...order, status },
      "store-1",
      "attempt-1",
    )).toBe(false);
  });

  it("preserves a new cart", () => {
    expect(canCompleteCheckout(
      order, "store-1", "attempt-2",
    )).toBe(false);
  });

  it("preserves another store cart", () => {
    expect(canCompleteCheckout(
      order, "store-2", "attempt-1",
    )).toBe(false);
  });

  it.each([null, undefined, ""])(
    "rejects missing current identity %s",
    key => {
      expect(canCompleteCheckout(
        order, "store-1", key,
      )).toBe(false);
    },
  );

  it.each([null, ""])(
    "rejects orders without identity %s",
    checkoutKey => {
      expect(canCompleteCheckout(
        { ...order, checkoutKey },
        "store-1",
        "attempt-1",
      )).toBe(false);
    },
  );

  it("rejects two missing identities", () => {
    expect(canCompleteCheckout(
      { ...order, checkoutKey: null },
      "store-1",
      null,
    )).toBe(false);
  });

  it("rejects missing store identity", () => {
    expect(canCompleteCheckout(
      { ...order, storeId: "" },
      "",
      "attempt-1",
    )).toBe(false);
  });

  it("preserves identity case sensitivity", () => {
    expect(canCompleteCheckout(
      order, "store-1", "ATTEMPT-1",
    )).toBe(false);
  });

  it("does not mutate the order", () => {
    const snapshot = { ...order };

    canCompleteCheckout(
      order, "store-1", "attempt-1",
    );

    expect(order).toEqual(snapshot);
  });
});
