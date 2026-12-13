import Stripe from "stripe";

/**
 * Stripe Checkout. Payment methods (cards, TWINT, Apple Pay, Google Pay, PostFinance)
 * are switched on in the Stripe dashboard, not in code.
 * Without STRIPE_SECRET_KEY the shop runs in test mode and orders are marked paid instantly — but only locally.
 */
let stripe: Stripe | null = null;

export function getStripe(): Stripe | null {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  stripe ??= new Stripe(process.env.STRIPE_SECRET_KEY);
  return stripe;
}

/**
 * How orders are taken: "stripe" with a key; without one "test" (paid at once, no money) in local development,
 * but "closed" on a Vercel preview or production deployment — a missing key must never mean free orders.
 */
export type CheckoutMode = "stripe" | "test" | "closed";

export function checkoutMode(env: Record<string, string | undefined> = process.env): CheckoutMode {
  if (env.STRIPE_SECRET_KEY) return "stripe";

  if (
    env.VERCEL_ENV === "preview" ||
    env.VERCEL_ENV === "production"
  ) return "closed";

  return env.NODE_ENV === "development" ||
    env.NODE_ENV === "test"
    ? "test"
    : "closed";
}

const STRIPE_LOCALES = { de: "de", fr: "fr", it: "it", en: "en" } as const;

export async function createCheckoutSession(params: {
  orderId: string;
  storeSlug: string;
  email: string;
  locale: string;
  currency: string;
  shipping: number;
  items: { title: string; options: Record<string, string>; unitPrice: number; quantity: number }[];
  successUrl: string;
  cancelUrl: string;
  expiresAt: number;
}) {
  const s = getStripe();
  if (!s) throw new Error("Stripe is not configured");

  if (
    !Number.isSafeInteger(params.expiresAt) ||
    params.expiresAt <= 0
  ) {
    throw new Error("INVALID_PAYMENT_EXPIRATION");
  }

  const currency = params.currency.toLowerCase();
  const session = await s.checkout.sessions.create({
    mode: "payment",
    customer_email: params.email,
    locale: STRIPE_LOCALES[params.locale as keyof typeof STRIPE_LOCALES] ?? "auto",
    line_items: params.items.map((i) => ({
      quantity: i.quantity,
      price_data: {
        currency,
        unit_amount: i.unitPrice,
        product_data: {
          name: i.title,
          description: Object.values(i.options).join(" / ") || undefined,
        },
      },
    })),
    shipping_options: [
      {
        shipping_rate_data: {
          type: "fixed_amount",
          display_name: "Swiss Post",
          fixed_amount: { amount: params.shipping, currency },
        },
      },
    ],
    metadata: { orderId: params.orderId, store: params.storeSlug },
    payment_intent_data: { metadata: { orderId: params.orderId } },
    expires_at: params.expiresAt,
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
  }, {
    idempotencyKey: `checkout-session:v1:${params.orderId}`,
  });

  return session;
}
