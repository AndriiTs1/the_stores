import { describe, expect, it } from "vitest";
import {
  MAX_CART_LINES,
  canAddCartVariant,
} from "./cart-capacity";

const entries = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    v: `variant-${i}`,
  }));

describe("cart capacity", () => {
  it("keeps the existing limit of 50 lines", () => {
    expect(MAX_CART_LINES).toBe(50);
  });

  it("allows adding to an empty cart", () => {
    expect(canAddCartVariant([], "new")).toBe(true);
  });

  it("allows the fiftieth distinct variant", () => {
    expect(canAddCartVariant(entries(49), "new")).toBe(true);
  });

  it("rejects the fifty-first distinct variant", () => {
    expect(canAddCartVariant(entries(50), "new")).toBe(false);
  });

  it("allows updating an existing variant in a full cart", () => {
    expect(
      canAddCartVariant(entries(50), "variant-0"),
    ).toBe(true);
  });

  it("allows adding after a line has been removed", () => {
    const cart = entries(50).slice(1);

    expect(canAddCartVariant(cart, "new")).toBe(true);
  });

  it("does not mutate existing cart entries", () => {
    const cart = entries(50);
    const before = structuredClone(cart);

    canAddCartVariant(cart, "new");

    expect(cart).toEqual(before);
  });
});

describe("cart cookie capacity", () => {
  it("accepts an empty cart", async () => {
    const { fitsCartCookie } = await import("./cart-capacity");
    expect(fitsCartCookie("store", [])).toBe(true);
  });

  it("accepts 50 typical variant identifiers", async () => {
    const { fitsCartCookie } = await import("./cart-capacity");
    const cart = Array.from({ length: 50 }, (_, i) => ({
      v: `c${String(i).padStart(24, "0")}`,
      q: 99,
    }));
    expect(fitsCartCookie("store", cart)).toBe(true);
  });

  it("rejects oversized encoded values", async () => {
    const { fitsCartCookie } = await import("./cart-capacity");
    expect(fitsCartCookie("store", [
      { v: "x".repeat(4000), q: 1 },
    ])).toBe(false);
  });

  it("accounts for URL encoding", async () => {
    const { fitsCartCookie } = await import("./cart-capacity");
    expect(fitsCartCookie("store", [
      { v: "%".repeat(1500), q: 1 },
    ])).toBe(false);
  });
});
