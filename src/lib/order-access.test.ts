import { describe, expect, it } from "vitest";

import {
  createOrderAccessToken,
  verifyOrderAccessToken,
  orderAccessCookieName,
  orderAccessCookieOptions,
  ORDER_ACCESS_MAX_AGE,
} from "./order-access";

const secret = "a".repeat(64);
const now = 1800000000;
const store = "store-1";
const order = "order-1";

const issue = () =>
  createOrderAccessToken(store, order, secret, now);

const verify = (token: string | undefined) =>
  verifyOrderAccessToken(token, store, order, secret, now);

describe("Order access security", () => {
  it("accepts a valid signed token", () => {
    expect(verify(issue())).toBe(true);
  });

  it("rejects missing tokens", () => {
    expect(verify(undefined)).toBe(false);
  });

  it("rejects access to another order", () => {
    expect(verifyOrderAccessToken(
      issue(), store, "order-2", secret, now,
    )).toBe(false);
  });

  it("rejects access to another store", () => {
    expect(verifyOrderAccessToken(
      issue(), "store-2", order, secret, now,
    )).toBe(false);
  });

  it("rejects a different signing secret", () => {
    expect(verifyOrderAccessToken(
      issue(), store, order, "b".repeat(64), now,
    )).toBe(false);
  });

  it("rejects expired tokens", () => {
    expect(verifyOrderAccessToken(
      issue(), store, order, secret,
      now + ORDER_ACCESS_MAX_AGE,
    )).toBe(false);
  });

  it("accepts a token immediately before expiration", () => {
    expect(verifyOrderAccessToken(
      issue(), store, order, secret,
      now + ORDER_ACCESS_MAX_AGE - 1,
    )).toBe(true);
  });

  it("rejects a modified signature", () => {
    const [expires, sig] = issue().split(".");
    const modified = (sig[0] === "a" ? "b" : "a") + sig.slice(1);

    expect(verify(`${expires}.${modified}`)).toBe(false);
  });

  it("rejects a modified expiration", () => {
    const [expires, sig] = issue().split(".");

    expect(verify(`${Number(expires) - 1}.${sig}`)).toBe(false);
  });

  it("rejects a token issued in the future", () => {
    const token = createOrderAccessToken(
      store, order, secret, now + 60,
    );

    expect(verify(token)).toBe(false);
  });

  it.each([
    "",
    "invalid",
    "123.invalid",
    "x".repeat(10000),
    "123.456.extra",
  ])("rejects malformed token", token => {
    expect(verify(token)).toBe(false);
  });

  it("fails closed with a weak signing secret", () => {
    expect(() => createOrderAccessToken(
      store, order, "weak", now,
    )).toThrow("ORDER_ACCESS_SECRET_NOT_CONFIGURED");

    expect(verifyOrderAccessToken(
      issue(), store, order, "weak", now,
    )).toBe(false);
  });

  it("rejects an empty store or order", () => {
    expect(() => createOrderAccessToken(
      "", order, secret, now,
    )).toThrow("INVALID_ORDER_ACCESS_SCOPE");

    expect(() => createOrderAccessToken(
      store, "", secret, now,
    )).toThrow("INVALID_ORDER_ACCESS_SCOPE");
  });

  it("does not expose store or order identifiers", () => {
    expect(issue()).not.toContain(store);
    expect(issue()).not.toContain(order);
  });

  it("isolates cookies between stores", () => {
    expect(orderAccessCookieName(store, order))
      .not.toBe(orderAccessCookieName("store-2", order));
  });

  it("isolates cookies between orders", () => {
    expect(orderAccessCookieName(store, order))
      .not.toBe(orderAccessCookieName(store, "order-2"));
  });

  it("uses protected cookie attributes", () => {
    expect(orderAccessCookieOptions(true)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: ORDER_ACCESS_MAX_AGE,
    });
  });

  it("supports local HTTP development", () => {
    expect(orderAccessCookieOptions(false).secure).toBe(false);
  });
});
