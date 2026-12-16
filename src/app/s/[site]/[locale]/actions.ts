"use server";

import { parseCheckoutContact } from "@/lib/validation";

import { buildPaymentRequest } from "@/lib/payment-request";
import { canCompleteCheckout } from "@/lib/checkout-completion";
import { verifyCartIdentity } from "@/lib/checkout-cart-identity";

import { cookies, headers } from "next/headers";
import { resolvePaymentOrigin } from "@/lib/payment-origin";
import {
  checkoutCartCookieName,
  verifyBoundCartIdentity,
} from "@/lib/checkout-cart-identity";
import { createCheckoutFingerprint } from "@/lib/checkout-fingerprint";
import {
  assertOrderAccessConfigured,
  createOrderAccessToken,
  verifyOrderAccessToken,
  orderAccessCookieName,
  orderAccessCookieOptions,
} from "@/lib/order-access";
import { redirect } from "next/navigation";
import { clearCart, getCartLines, readCart, writeCart, type CartLine } from "@/lib/cart";
import { db } from "@/lib/db";
import { canAddCartVariant, fitsCartCookie } from "@/lib/cart-capacity";
import { inventoryInclude, onlineStock } from "@/lib/inventory";
import {
  createPendingOrder,
  DeliveryUnavailableError,
  EmptyCartError,
  markOrderPaid,
  OrderValidationError,
  OutOfStockError,
} from "@/lib/orders";
import { checkoutMode, createCheckoutSession, getStripe } from "@/lib/payments";
import { getBase, getStoreAndLocale } from "@/lib/tenant";
import { addToCartSchema, cartLineSchema, checkoutSchema, type FieldErrors } from "@/lib/validation";

export type AddToCartState = { error?: string };

/** Product page form (useActionState): validates with addToCartSchema, returns an error code or redirects to the cart. */
export async function addToCart(
  site: string,
  locale: string,
  _prev: AddToCartState,
  formData: FormData,
): Promise<AddToCartState> {
  const { store } = await getStoreAndLocale(site, locale);
  const parsed = addToCartSchema.safeParse({
    variantId: formData.get("variantId"),
    quantity: formData.get("quantity"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "invalid" };
  const { variantId, quantity } = parsed.data;

  const variant = await findVariant(store.id, variantId);
  const max = variant ? Math.min(99, onlineStock(variant.inventory)) : 0;
  if (!variant || max === 0) return { error: "variant" };

  // Same variant added again: quantities add up, capped by what can be sold online.
  const cart = await readCart(store.id);
  if (!canAddCartVariant(cart, variantId)) {
    return { error: "cartLimit" };
  }

  const existing = cart.find((e) => e.v === variantId);
  if (existing) existing.q = Math.min(max, existing.q + quantity);
  else cart.push({ v: variantId, q: Math.min(max, quantity) });
  if (!fitsCartCookie(store.id, cart)) {
    return { error: "cartLimit" };
  }

  await writeCart(store.id, cart);

  redirect(`${await getBase()}/${locale}/cart`);
}

function findVariant(storeId: string, variantId: string) {
  return db.productVariant.findFirst({
    where: { id: variantId, product: { storeId, status: "ACTIVE" } },
    include: inventoryInclude,
  });
}

export type CartState = { lines: CartLine[] };

/** Set a line's quantity (0 removes it), capped by online stock. Returns the saved cart. */
async function setCartLine(site: string, locale: string, input: unknown): Promise<CartState> {
  const { store } = await getStoreAndLocale(site, locale);
  const parsed = cartLineSchema.safeParse(input);
  if (!parsed.success) return { lines: await getCartLines(store.id, locale) };
  const { variantId, quantity } = parsed.data;

  let cart = await readCart(store.id);
  const variant = quantity > 0 ? await findVariant(store.id, variantId) : null;
  if (quantity === 0 || !variant) {
    cart = cart.filter((e) => e.v !== variantId);
  } else {
    const stock = onlineStock(variant.inventory);
    // Sold out meanwhile: leave the line as it is (the cart shows the stock warning).
    if (stock > 0) {
      const q = Math.min(quantity, stock, 99);
      const existing = cart.find((e) => e.v === variantId);
      if (existing) existing.q = q;
      else if (canAddCartVariant(cart, variantId)) {
        cart.push({ v: variantId, q });
      } else {
        return { lines: await getCartLines(store.id, locale, cart) };
      }
    }
  }
  await writeCart(store.id, cart);
  return { lines: await getCartLines(store.id, locale, cart) };
}

/** Stepper in the cart (called from startTransition). */
export async function updateCartLine(
  site: string,
  locale: string,
  input: { variantId: string; quantity: number },
): Promise<CartState> {
  return setCartLine(site, locale, input);
}

/** No-JS fallback: the stepper is a real form; "set" comes from the −/+/remove button, else the typed quantity. */
export async function updateCartLineForm(site: string, locale: string, formData: FormData) {
  const set = formData.get("set");
  const typed = formData.get("quantity");
  // A typed 0 is ignored like an empty field; removing is the "remove" button (set=0).
  if (set != null || (typed != null && Number(typed) > 0)) {
    await setCartLine(site, locale, { variantId: formData.get("variantId"), quantity: set ?? typed });
  }
  redirect(`${await getBase()}/${locale}/cart`);
}

/** closed: orders are switched off (checkoutMode); nothing was created. */
export type CheckoutState = { fieldErrors?: FieldErrors; closed?: boolean };

export async function placeOrderWithIdentity(
  site: string,
  locale: string,
  identity: string,
  prev: CheckoutState,
  formData: FormData,
): Promise<CheckoutState> {
  if (checkoutMode() === "closed") {
    return { closed: true };
  }

  const { store } = await getStoreAndLocale(site, locale);

  assertOrderAccessConfigured();

  const currentIdentity = (await cookies()).get(
    checkoutCartCookieName(store.id),
  )?.value;

  const key = verifyBoundCartIdentity(
    identity,
    currentIdentity,
    store.id,
  );

  if (!key) {
    throw new Error("INVALID_CHECKOUT_IDENTITY");
  }

  return placeOrder(site, locale, prev, formData, key);
}

/** Used with useActionState: returns field errors (same codes as the browser), redirects on success. */
async function placeOrder(
  site: string,
  locale: string,
  _prev: CheckoutState,
  formData: FormData,
  checkoutKey: string,
): Promise<CheckoutState> {
  // Before anything else: no order, no stock reserved, whatever the form says.
  const mode = checkoutMode();
  if (mode === "closed") return { closed: true };

  const { store } = await getStoreAndLocale(site, locale);
  const base = await getBase();

  const checkoutData: Record<string, FormDataEntryValue> = {};
  const fieldErrors: FieldErrors = {};

  for (const field of [
    ...Object.keys(checkoutSchema.shape),
    "firstName",
    "lastName",
  ]) {
    const values = formData.getAll(field);

    if (values.length > 1) {
      fieldErrors[field] = "invalid";
      continue;
    }

    if (values.length === 1) {
      checkoutData[field] = values[0];
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { fieldErrors };
  }

  const parsed = parseCheckoutContact(checkoutData);
  if (!parsed.success) {
    return { fieldErrors: parsed.fieldErrors };
  }
  const { email, phone, ...rest } = parsed.data;
  const address = { ...rest, phone: phone || undefined };

  const lines = await getCartLines(store.id, locale);

  if (lines.length === 0) {
    const existing = await db.order.findUnique({
      where: {
        storeId_checkoutKey: {
          storeId: store.id,
          checkoutKey,
        },
      },
      select: { id: true },
    });

    if (existing) {
      (await cookies()).set(
        orderAccessCookieName(store.id, existing.id),
        createOrderAccessToken(store.id, existing.id),
        orderAccessCookieOptions(
          process.env.NODE_ENV === "production",
        ),
      );

      redirect(`${base}/${locale}/order/${existing.id}`);
    }

    redirect(`${base}/${locale}/cart`);
  }

  assertOrderAccessConfigured();

  const origin = mode === "stripe"
    ? await resolvePaymentOrigin({
        host: (await headers()).get("host"),
        base,
        storeId: store.id,
        storeSlug: store.slug,
        ownsDomain: async (host, storeId) =>
          Boolean(await db.domain.findFirst({
            where: { host, storeId },
            select: { id: true },
          })),
      })
    : "";

  const cookieStore = await cookies();

  const fingerprint = createCheckoutFingerprint({
    storeId: store.id,
    currency: store.currency,
    locale,
    mode,
    origin,
    base,
    contact: parsed.data,
    shippingFlat: store.shippingFlat,
    freeShippingFrom: store.freeShippingFrom,
    vatRateBp: store.vatRateBp,
    items: lines.map(line => ({
      variantId: line.variantId,
      title: line.title,
      sku: line.sku,
      options: line.options,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      lineTotal: line.lineTotal,
    })),
  });

  let order;
  try {
    order = await createPendingOrder({
      store,
      locale,
      email,
      address,
      lines,
      checkout: {
        key: checkoutKey,
        fingerprint,
        paymentOrigin: origin,
      },
    });
  } catch (e) {
    if (e instanceof DeliveryUnavailableError) {
      return { fieldErrors: { country: "country" } };
    }
    if (e instanceof OrderValidationError) {
      return { fieldErrors: e.fieldErrors };
    }
    if (e instanceof EmptyCartError) {
      redirect(`${base}/${locale}/cart`);
    }
    if (e instanceof OutOfStockError) redirect(`${base}/${locale}/cart?error=stock`);
    throw e;
  }

  const orderUrl = `${base}/${locale}/order/${order.id}`;

  cookieStore.set(
    orderAccessCookieName(store.id, order.id),
    createOrderAccessToken(store.id, order.id),
    orderAccessCookieOptions(
      process.env.NODE_ENV === "production",
    ),
  );

  // Replayed requests must not initiate another payment
  // for an order that is no longer pending.
  if (order.status !== "PENDING") {
    redirect(orderUrl);
  }

  // An attached payment must be reconciled through its
  // existing order, never replaced by another payment.
  if (order.paymentProvider || order.paymentRef) {
    redirect(orderUrl);
  }

  // Test mode: no payment provider configured yet.
  if (mode === "test") {
    await markOrderPaid(order.id, "test", `test_${order.id}`);
    redirect(orderUrl);
  }

  // Never extend the original payment window on retry.
  const paymentExpiresAt = Math.floor(
    (order.paymentExpiresAt ?? order.createdAt).getTime() / 1000,
  ) + (order.paymentExpiresAt ? 0 : 60 * 60);

  if (
    !Number.isSafeInteger(paymentExpiresAt) ||
    paymentExpiresAt <= Math.floor(Date.now() / 1000) + 30 * 60
  ) {
    redirect(orderUrl);
  }

  // A failed network response does not prove that Stripe
  // failed to create the session. Preserve the reservation.
  let session: Awaited<ReturnType<typeof createCheckoutSession>>;
  let attached: { count: number };

  try {
    session = await createCheckoutSession(
      buildPaymentRequest({
        order,
        storeSlug: store.slug,
        origin,
        base,
        expiresAt: paymentExpiresAt,
      }),
    );

    if (!session.id || !session.url) {
      throw new Error("PAYMENT_SESSION_INCOMPLETE");
    }

    if (
      session.mode !== "payment" ||
      session.metadata?.orderId !== order.id ||
      session.metadata?.store !== store.slug ||
      session.amount_total !== order.total ||
      session.currency?.toLowerCase() !==
        order.currency.toLowerCase() ||
      session.status !== "open" ||
      session.payment_status !== "unpaid" ||
      !Number.isSafeInteger(session.expires_at) ||
      session.expires_at <= Math.floor(Date.now() / 1000)
    ) {
      throw new Error("PAYMENT_SESSION_MISMATCH");
    }

    const paymentUrl = new URL(session.url);

    if (
      paymentUrl.protocol !== "https:" ||
      paymentUrl.hostname !== "checkout.stripe.com" ||
      paymentUrl.username ||
      paymentUrl.password ||
      paymentUrl.port
    ) {
      throw new Error("INVALID_PAYMENT_URL");
    }

    // Do not expire a potentially shared idempotent session
    // when persistence fails. Recovery must reconcile it.
    attached = await db.order.updateMany({
      where: {
        id: order.id,
        storeId: store.id,
        status: "PENDING",
        paymentProvider: null,
        paymentRef: null,
      },
      data: {
        paymentProvider: "stripe",
        paymentRef: session.id,
      },
    });
  } catch {
    console.error("CHECKOUT_PAYMENT_RECOVERY_REQUIRED");
    redirect(orderUrl);
  }

  if (attached.count !== 1) {
    redirect(orderUrl);
  }

  redirect(session.url);
}


/** Resume an existing payment without creating another order. */
export async function resumeOrderPayment(
  site: string,
  locale: string,
  orderId: string,
  feedback = false,
): Promise<void | { error: "unavailable" | "status" }> {
  const { store } = await getStoreAndLocale(site, locale);
  const base = await getBase();

  if (
    typeof orderId !== "string" ||
    !orderId ||
    orderId.length > 128
  ) {
    throw new Error("INVALID_ORDER");
  }

  const cookieStore = await cookies();

  if (!verifyOrderAccessToken(
    cookieStore.get(
      orderAccessCookieName(store.id, orderId),
    )?.value,
    store.id,
    orderId,
  )) {
    throw new Error("ORDER_ACCESS_DENIED");
  }

  const orderUrl = `${base}/${locale}/order/${orderId}`;

  const order = await db.order.findFirst({
    where: {
      id: orderId,
      storeId: store.id,
    },
    include: { items: true },
  });

  if (
    !order ||
    order.status !== "PENDING"
  ) {
    redirect(orderUrl);
  }

  const stripe = getStripe();

  if (!stripe) {
    if (feedback) return { error: "unavailable" };
    redirect(orderUrl);
  }

  let paymentRef = order.paymentRef;

  if (!paymentRef) {
    if (
      order.paymentProvider !== null ||
      !order.checkoutKey ||
      !order.checkoutFingerprint ||
      !order.paymentOrigin ||
      !order.paymentExpiresAt ||
      order.locale !== locale ||
      order.items.length === 0
    ) {
      redirect(orderUrl);
    }

    const origin = await resolvePaymentOrigin({
      host: (await headers()).get("host"),
      base,
      storeId: store.id,
      storeSlug: store.slug,
      ownsDomain: async (host, storeId) =>
        Boolean(await db.domain.findFirst({
          where: { host, storeId },
          select: { id: true },
        })),
    });

    const expiresAt = Math.floor(
      order.paymentExpiresAt.getTime() / 1000,
    );

    if (
      origin !== order.paymentOrigin ||
      !Number.isSafeInteger(expiresAt) ||
      expiresAt <= Math.floor(Date.now() / 1000) + 30 * 60
    ) {
      redirect(orderUrl);
    }

    try {
      const recovered = await createCheckoutSession(
        buildPaymentRequest({
          order,
          storeSlug: store.slug,
          origin,
          base,
          expiresAt,
        }),
      );

      if (
        !recovered.id ||
        recovered.mode !== "payment" ||
        recovered.metadata?.orderId !== order.id ||
        recovered.metadata?.store !== store.slug ||
        recovered.amount_total !== order.total ||
        recovered.currency?.toLowerCase() !==
          order.currency.toLowerCase()
      ) {
        throw new Error("PAYMENT_SESSION_MISMATCH");
      }

      const attached = await db.order.updateMany({
        where: {
          id: order.id,
          storeId: store.id,
          status: "PENDING",
          paymentProvider: null,
          paymentRef: null,
        },
        data: {
          paymentProvider: "stripe",
          paymentRef: recovered.id,
        },
      });

      if (attached.count === 1) {
        paymentRef = recovered.id;
      }
    } catch {
      console.error("CHECKOUT_PAYMENT_RECOVERY_REQUIRED");
    }

    if (!paymentRef) {
      if (feedback) return { error: "unavailable" };
      redirect(orderUrl);
    }
  } else if (order.paymentProvider !== "stripe") {
    redirect(orderUrl);
  }

  let session: Awaited<
    ReturnType<typeof stripe.checkout.sessions.retrieve>
  >;

  try {
    session = await stripe.checkout.sessions.retrieve(
      paymentRef,
    );
  } catch {
    console.error("CHECKOUT_PAYMENT_RETRIEVAL_FAILED");
    if (feedback) return { error: "unavailable" };
    redirect(orderUrl);
  }

  if (
    session.id !== paymentRef ||
    session.mode !== "payment" ||
    session.metadata?.orderId !== order.id ||
    session.metadata?.store !== store.slug ||
    session.amount_total !== order.total ||
    session.currency?.toLowerCase() !==
      order.currency.toLowerCase()
  ) {
    throw new Error("PAYMENT_SESSION_MISMATCH");
  }

  if (
    session.status !== "open" ||
    session.payment_status !== "unpaid" ||
    !session.url ||
    !Number.isSafeInteger(session.expires_at) ||
    session.expires_at <= Math.floor(Date.now() / 1000)
  ) {
    if (feedback) return { error: "status" };
    redirect(orderUrl);
  }

  const paymentUrl = new URL(session.url);

  if (
    paymentUrl.protocol !== "https:" ||
    paymentUrl.hostname !== "checkout.stripe.com" ||
    paymentUrl.username ||
    paymentUrl.password ||
    paymentUrl.port
  ) {
    throw new Error("INVALID_PAYMENT_URL");
  }

  redirect(paymentUrl.href);
}

export async function resumeOrderPaymentWithFeedback(
  site: string,
  locale: string,
  orderId: string,
  _previous: {
    error?: "unavailable" | "status";
  },
): Promise<{
  error?: "unavailable" | "status";
}> {
  void _previous;

  return (
    await resumeOrderPayment(site, locale, orderId, true)
  ) ?? {};
}



/** Complete only the paid purchase belonging to this browser. */
export async function completeCheckout(
  site: string,
  locale: string,
  orderId: string,
): Promise<boolean> {
  if (
    typeof orderId !== "string" ||
    !orderId ||
    orderId.length > 128
  ) {
    return false;
  }

  const { store } = await getStoreAndLocale(site, locale);
  const cookieStore = await cookies();

  if (!verifyOrderAccessToken(
    cookieStore.get(
      orderAccessCookieName(store.id, orderId),
    )?.value,
    store.id,
    orderId,
  )) {
    return false;
  }

  const order = await db.order.findFirst({
    where: { id: orderId, storeId: store.id },
    select: {
      storeId: true,
      status: true,
      checkoutKey: true,
    },
  });

  if (!order) return false;

  const key = verifyCartIdentity(
    cookieStore.get(
      checkoutCartCookieName(store.id),
    )?.value,
    store.id,
  );

  if (!canCompleteCheckout(order, store.id, key)) {
    return false;
  }

  await clearCart(store.id);
  cookieStore.delete(checkoutCartCookieName(store.id));

  return true;
}
