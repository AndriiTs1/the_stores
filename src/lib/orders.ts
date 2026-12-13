import { db } from "./db";
import { getStripe } from "./payments";
import type { CartLine } from "./cart";
import { computeCart } from "./money";
import { isDeliveryCountryAvailable } from "./delivery-market";
import {
  releaseStock,
  reserveStock,
  type StockAllocation,
} from "./inventory";
import type { Store } from "./tenant";
import {
  checkoutSchema,
  toFieldErrors,
  type FieldErrors,
} from "./validation";

export type ShippingAddress = {
  salutation?: "" | "mr" | "ms";
  addressDetails?: string;
  name: string;
  street: string;
  zip: string;
  city: string;
  country: string;
  phone?: string;
};

export class DeliveryUnavailableError extends Error {
  constructor(public country: string) {
    super(`Delivery unavailable: ${country}`);
    this.name = "DeliveryUnavailableError";
  }
}

export class OrderValidationError extends Error {
  constructor(public readonly fieldErrors: FieldErrors) {
    super("Invalid order contact data");
    this.name = "OrderValidationError";
  }
}

export class CheckoutConflictError extends Error {
  constructor() {
    super("CHECKOUT_ATTEMPT_CONFLICT");
    this.name = "CheckoutConflictError";
  }
}

export class EmptyCartError extends Error {
  constructor() {
    super("Cannot create an order with an empty cart");
    this.name = "EmptyCartError";
  }
}

export class OutOfStockError extends Error {
  constructor(public sku: string) {
    super(`Out of stock: ${sku}`);
  }
}

/**
 * Create a PENDING order and reserve its stock in one transaction.
 * Stock is given back if payment fails or the checkout session expires.
 */
export async function createPendingOrder(input: {
  store: Store;
  locale: string;
  email: string;
  address: ShippingAddress;
  lines: CartLine[];
  checkout?: {
    key: string;
    fingerprint: string;
    paymentOrigin: string;
  };
}) {
  const { store, locale, lines } = input;

  // Enforce delivery coverage at the service boundary,
  // before pricing, transactions or stock reservations.
  if (!isDeliveryCountryAvailable(input.address.country)) {
    throw new DeliveryUnavailableError(input.address.country);
  }

  const parsed = checkoutSchema.safeParse({
    ...input.address,
    email: input.email,
  });

  if (!parsed.success) {
    throw new OrderValidationError(
      toFieldErrors(parsed.error),
    );
  }

  const { email, phone, ...shippingAddress } = parsed.data;

  const address: ShippingAddress = {
    ...shippingAddress,
    phone: phone || undefined,
  };

  if (lines.length === 0) {
    throw new EmptyCartError();
  }

  const { subtotal, shipping, total, vatAmount } = computeCart(lines, store);

  return db.$transaction(async (tx) => {
    const checkout = input.checkout;

    if (checkout) {
      const lockKey = JSON.stringify([
        "checkout:v1",
        store.id,
        checkout.key,
      ]);

      await tx.$queryRaw`
        SELECT 1::int AS locked
        FROM pg_advisory_xact_lock(
          hashtextextended(${lockKey}, 0)
        )
      `;

      const existing = await tx.order.findUnique({
        where: {
          storeId_checkoutKey: {
            storeId: store.id,
            checkoutKey: checkout.key,
          },
        },
        include: { items: true },
      });

      if (existing) {
        if (
          existing.checkoutFingerprint !== checkout.fingerprint ||
          existing.paymentOrigin !== checkout.paymentOrigin
        ) {
          throw new CheckoutConflictError();
        }

        return existing;
      }
    }

    const allocations = new Map<string, StockAllocation[]>();

    for (const line of [...lines].sort((a, b) =>
      a.variantId.localeCompare(b.variantId)
    )) {
      if (allocations.has(line.variantId)) {
        throw new Error("DUPLICATE_CART_VARIANT");
      }

      const allocation: StockAllocation[] = [];

      const ok = await reserveStock(
        tx,
        store.id,
        line.variantId,
        line.quantity,
        allocation,
      );

      if (!ok) throw new OutOfStockError(line.sku);

      allocations.set(line.variantId, allocation);
    }

    const { orderCounter } = await tx.store.update({
      where: { id: store.id },
      data: { orderCounter: { increment: 1 } },
      select: { orderCounter: true },
    });

    const customer = await tx.customer.upsert({
      where: { storeId_email: { storeId: store.id, email } },
      update: { name: address.name, phone: address.phone },
      create: { storeId: store.id, email, name: address.name, phone: address.phone },
    });

    return tx.order.create({
      data: {
        storeId: store.id,
        number: orderCounter,
        customerId: customer.id,
        email,
        locale,
        currency: store.currency,
        subtotal,
        shipping,
        total,
        vatAmount,
        shippingAddress: address,
        ...(input.checkout ? {
          checkoutKey: input.checkout.key,
          checkoutFingerprint: input.checkout.fingerprint,
          paymentOrigin: input.checkout.paymentOrigin,
          paymentExpiresAt: new Date(
            Math.floor(Date.now() / 1000) * 1000 + 3600000,
          ),
        } : {}),
        items: {
          create: lines.map((l) => ({
            variantId: l.variantId,
            title: l.title,
            sku: l.sku,
            options: l.options,
            unitPrice: l.unitPrice,
            quantity: l.quantity,
            lineTotal: l.lineTotal,
            stockAllocation: allocations.get(l.variantId)!,
          })),
        },
      },
      include: { items: true },
    });
  });
}

export async function markOrderPaid(
  orderId: string,
  provider: string,
  paymentRef: string,
) {
  if (
    (provider !== "stripe" && provider !== "test") ||
    !orderId.trim() ||
    !paymentRef.trim()
  ) {
    throw new Error("INVALID_PAYMENT_TRANSITION");
  }

  return db.order.updateMany({
    where: {
      id: orderId,
      status: "PENDING",
      ...(provider === "stripe"
        ? { paymentProvider: "stripe", paymentRef }
        : { paymentProvider: null, paymentRef: null }),
    },
    data: {
      status: "PAID",
      paymentProvider: provider,
      paymentRef,
      paidAt: new Date(),
    },
  });
}

/** Cancel a PENDING order and return its reserved stock. */
export async function cancelPendingOrder(
  orderId: string,
  expectedStripeRef?: string,
) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order || order.status !== "PENDING") return false;

    if (expectedStripeRef !== undefined) {
      if (
        order.paymentProvider !== "stripe" ||
        order.paymentRef !== expectedStripeRef
      ) return false;
    } else if (
      order.paymentProvider === "stripe" ||
      order.paymentRef
    ) {
      return false;
    }

    // Only one concurrent operation can transition this order from PENDING.
    const claimed = await tx.order.updateMany({
      where: {
        id: orderId,
        status: "PENDING",
        paymentProvider: expectedStripeRef === undefined
          ? null
          : "stripe",
        paymentRef: expectedStripeRef ?? null,
      },
      data: { status: "CANCELLED" },
    });
    if (claimed.count !== 1) return false;

    // Release stock only after successfully claiming the cancellation.
    for (const item of [...order.items].sort((a, b) =>
      (a.variantId ?? "").localeCompare(b.variantId ?? "")
    )) {
      if (!item.variantId) {
        throw new Error("STOCK_VARIANT_MISSING");
      }

      await releaseStock(
        tx,
        order.storeId,
        item.variantId,
        item.quantity,
        item.stockAllocation,
      );
    }

    return true;
  });
}

/** Cancel only after the provider confirms an expired session. */
export async function cancelOrderSafely(
  storeId: string,
  orderId: string,
): Promise<boolean> {
  const order = await db.order.findFirst({
    where: { id: orderId, storeId, status: "PENDING" },
    include: { store: { select: { slug: true } } },
  });

  if (!order) return false;

  // A reference-free order may still be initializing payment.
  // Do not cancel it from a customer or administrative request.
  if (
    order.paymentProvider !== "stripe" ||
    !order.paymentRef
  ) return false;

  const stripe = getStripe();
  if (!stripe) return false;

  const ref = order.paymentRef;
  let session = await stripe.checkout.sessions.retrieve(ref);

  const matchesOrder = (candidate: typeof session) =>
    candidate.id === ref &&
    candidate.mode === "payment" &&
    candidate.metadata?.orderId === order.id &&
    candidate.metadata?.store === order.store.slug &&
    candidate.amount_total === order.total &&
    candidate.currency?.toLowerCase() ===
      order.currency.toLowerCase();

  if (
    !matchesOrder(session) ||
    session.payment_status !== "unpaid"
  ) return false;

  if (session.status === "open") {
    try {
      session = await stripe.checkout.sessions.expire(ref);
    } catch {
      // Payment may have completed concurrently.
      // Never release stock on an ambiguous provider response.
      session = await stripe.checkout.sessions.retrieve(ref);
    }
  }

  if (
    !matchesOrder(session) ||
    session.status !== "expired" ||
    session.payment_status !== "unpaid"
  ) return false;

  return cancelPendingOrder(order.id, ref);
}
