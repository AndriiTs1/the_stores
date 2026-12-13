import type { createCheckoutSession } from "./payments";

type PaymentRequest = Parameters<
  typeof createCheckoutSession
>[0];

type OrderSnapshot = {
  id: string;
  email: string;
  locale: string;
  currency: string;
  shipping: number;
  items: {
    title: string;
    options: unknown;
    unitPrice: number;
    quantity: number;
  }[];
};

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function buildPaymentRequest(input: {
  order: OrderSnapshot;
  storeSlug: string;
  origin: string;
  base: string;
  expiresAt: number;
}): PaymentRequest {
  const {
    order, storeSlug, origin, base, expiresAt,
  } = input;

  const items = order.items.map(item => {
    if (
      !item.options ||
      typeof item.options !== "object" ||
      Array.isArray(item.options)
    ) {
      throw new Error("INVALID_PAYMENT_ITEM_OPTIONS");
    }

    const entries = Object.entries(item.options);

    if (entries.some(([, value]) =>
      typeof value !== "string"
    )) {
      throw new Error("INVALID_PAYMENT_ITEM_OPTIONS");
    }

    const options = Object.fromEntries(
      entries.sort(([a], [b]) => compare(a, b)),
    ) as Record<string, string>;

    return {
      title: item.title,
      options,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
    };
  });

  items.sort((a, b) =>
    compare(JSON.stringify(a), JSON.stringify(b))
  );

  return {
    orderId: order.id,
    storeSlug,
    email: order.email,
    locale: order.locale as PaymentRequest["locale"],
    currency: order.currency,
    shipping: order.shipping,
    expiresAt,
    items,
    successUrl:
      `${origin}${base}/${order.locale}/order/${order.id}`,
    cancelUrl:
      `${origin}${base}/${order.locale}/checkout/cancel?order=${encodeURIComponent(order.id)}`,
  };
}
