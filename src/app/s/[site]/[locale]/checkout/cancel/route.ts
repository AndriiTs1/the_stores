import { cookies } from "next/headers";
import {
  checkoutCartCookieName,
  verifyCartIdentity,
} from "@/lib/checkout-cart-identity";
import {
  orderAccessCookieName,
  verifyOrderAccessToken,
} from "@/lib/order-access";
import { NextResponse, type NextRequest } from "next/server";
import { readCart, writeCart } from "@/lib/cart";
import { MAX_CART_LINES, fitsCartCookie } from "@/lib/cart-capacity";
import { db } from "@/lib/db";
import { cancelOrderSafely } from "@/lib/orders";
import { getStoreAndLocale } from "@/lib/tenant";

type Context = RouteContext<"/s/[site]/[locale]/checkout/cancel">;

async function hasAccess(storeId: string, orderId: string) {
  const token = (await cookies()).get(
    orderAccessCookieName(storeId, orderId),
  )?.value;

  return verifyOrderAccessToken(token, storeId, orderId);
}

/** Returning from Stripe must not mutate orders or stock. */
export async function GET(req: NextRequest, ctx: Context) {
  const { site, locale: rawLocale } = await ctx.params;
  const { store, locale } = await getStoreAndLocale(site, rawLocale);
  const base = req.headers.get("x-store-base") ?? "";
  const orderId = req.nextUrl.searchParams.get("order");

  if (!orderId) {
    return NextResponse.redirect(
      new URL(`${base}/${locale}/cart`, req.url),
    );
  }

  if (!(await hasAccess(store.id, orderId))) {
    return new NextResponse(null, { status: 404 });
  }

  return NextResponse.redirect(
    new URL(
      `${base}/${locale}/order/${encodeURIComponent(orderId)}`,
      req.url,
    ),
  );
}

/** Only an authorized, same-origin POST may cancel an order. */
export async function POST(req: NextRequest, ctx: Context) {
  const origin = req.headers.get("origin");

  if (!origin || origin !== req.nextUrl.origin) {
    return new NextResponse(null, { status: 403 });
  }

  const { site, locale: rawLocale } = await ctx.params;
  const { store, locale } = await getStoreAndLocale(site, rawLocale);
  const base = req.headers.get("x-store-base") ?? "";

  const data = await req.formData();
  const ids = data.getAll("order");
  const orderId = ids[0];

  if (
    ids.length !== 1 ||
    typeof orderId !== "string" ||
    !orderId ||
    orderId.length > 128
  ) {
    return new NextResponse(null, { status: 400 });
  }

  if (!(await hasAccess(store.id, orderId))) {
    return new NextResponse(null, { status: 404 });
  }

  const order = await db.order.findFirst({
    where: { id: orderId, storeId: store.id },
    include: { items: true },
  });

  if (!order) {
    return new NextResponse(null, { status: 404 });
  }

  const orderUrl =
    `${base}/${locale}/order/${encodeURIComponent(orderId)}`;

  const redirect = (path: string) =>
    NextResponse.redirect(new URL(path, req.url), 303);

  if (order.status !== "PENDING" && order.status !== "CANCELLED") {
    return redirect(orderUrl);
  }

  const currentKey = verifyCartIdentity(
    (await cookies()).get(
      checkoutCartCookieName(store.id),
    )?.value,
    store.id,
  );

  if (
    !order.checkoutKey ||
    currentKey !== order.checkoutKey
  ) {
    return redirect(orderUrl);
  }

  const cart = await readCart(store.id);

  for (const item of order.items) {
    if (
      item.variantId &&
      !cart.some((entry) => entry.v === item.variantId)
    ) {
      cart.push({ v: item.variantId, q: item.quantity });
    }
  }

  const canRestore =
    cart.length <= MAX_CART_LINES &&
    cart.every(
      (entry) =>
        Number.isInteger(entry.q) &&
        entry.q >= 1 &&
        entry.q <= 99,
    ) &&
    fitsCartCookie(store.id, cart);

  if (!canRestore) {
    return redirect(`${base}/${locale}/cart?error=cartLimit`);
  }

  if (order.status === "PENDING") {
    const cancelled = await cancelOrderSafely(store.id, order.id);

    if (!cancelled) {
      // The Stripe webhook may have won the cancellation race.
      const current = await db.order.findFirst({
        where: { id: order.id, storeId: store.id },
        select: { status: true },
      });

      if (current?.status !== "CANCELLED") {
        return redirect(orderUrl);
      }
    }
  }

  if (cart.length === 0) {
    return redirect(orderUrl);
  }

  await writeCart(store.id, cart, {
    renewCheckoutIdentity: true,
  });

  return redirect(`${base}/${locale}/cart`);
}
