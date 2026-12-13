import { describe, expect, it } from "vitest";
import { buildPaymentRequest } from "./payment-request";

function input() {
  return {
    order: {
      id: "order-1",
      email: "customer@example.com",
      locale: "de",
      currency: "CHF",
      shipping: 900,
      items: [
        {
          title: "Jacket",
          options: { size: "M", color: "Black" },
          unitPrice: 5000,
          quantity: 1,
        },
        {
          title: "Shoes",
          options: { size: "42", color: "White" },
          unitPrice: 7000,
          quantity: 2,
        },
      ],
    },
    storeSlug: "demo",
    origin: "https://example.com",
    base: "/s/demo",
    expiresAt: 1800000000,
  };
}

describe("Deterministic payment request", () => {
  it("preserves the saved order identity", () => {
    const data = input();
    const result = buildPaymentRequest(data);

    expect(result).toMatchObject({
      orderId: data.order.id,
      email: data.order.email,
      locale: data.order.locale,
      currency: data.order.currency,
      shipping: data.order.shipping,
      expiresAt: data.expiresAt,
    });
  });

  it("preserves the original payment expiration", () => {
    expect(buildPaymentRequest(input()).expiresAt)
      .toBe(1800000000);
  });

  it("produces identical requests on retry", () => {
    expect(buildPaymentRequest(input()))
      .toEqual(buildPaymentRequest(input()));
  });

  it("ignores database item ordering", () => {
    const data = input();
    const first = buildPaymentRequest(data);

    data.order.items.reverse();

    expect(JSON.stringify(buildPaymentRequest(data)))
      .toBe(JSON.stringify(first));
  });

  it("ignores JSON property ordering", () => {
    const data = input();
    const first = buildPaymentRequest(data);

    data.order.items[0].options = {
      color: "Black", size: "M",
    };

    expect(JSON.stringify(buildPaymentRequest(data)))
      .toBe(JSON.stringify(first));
  });

  it("does not mutate the order snapshot", () => {
    const data = input();
    const before = JSON.stringify(data);

    buildPaymentRequest(data);

    expect(JSON.stringify(data)).toBe(before);
  });

  it("preserves prices and quantities", () => {
    const result = buildPaymentRequest(input());

    expect(result.items).toHaveLength(2);

    expect(result.items.reduce(
      (sum, item) =>
        sum + item.unitPrice * item.quantity,
      0,
    )).toBe(19000);
  });

  it("builds stable return URLs", () => {
    const result = buildPaymentRequest(input());

    expect(result.successUrl).toBe(
      "https://example.com/s/demo/de/order/order-1",
    );

    expect(result.cancelUrl).toBe(
      "https://example.com/s/demo/de/checkout/cancel?order=order-1",
    );
  });

  it("supports a custom store domain", () => {
    const result = buildPaymentRequest({
      ...input(), base: "",
    });

    expect(result.successUrl).toBe(
      "https://example.com/de/order/order-1",
    );
  });

  it.each([
    "de", "fr", "it", "en",
  ])("preserves locale %s", locale => {
    const data = input();
    data.order.locale = locale;

    const result = buildPaymentRequest(data);

    expect(result.locale).toBe(locale);
    expect(result.successUrl).toContain(
      `/${locale}/order/`,
    );
  });

  it.each([
    null, [], "invalid", { size: 42 },
  ])("rejects invalid options %j", options => {
    const data = input();

    const order = {
      ...data.order,
      items: [{
        ...data.order.items[0],
        options,
      }],
    };

    expect(() => buildPaymentRequest({
      ...data, order,
    })).toThrow("INVALID_PAYMENT_ITEM_OPTIONS");
  });
});
