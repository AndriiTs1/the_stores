import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  checkoutCartCookieName,
  checkoutCartCookieOptions,
  createCartIdentity,
  verifyCartIdentity,
} from "@/lib/checkout-cart-identity";
import { readCart } from "@/lib/cart";
import { checkoutMode } from "@/lib/payments";
import { getBase, getStoreAndLocale } from "@/lib/tenant";

export async function GET(
  req: NextRequest,
  { params }: RouteContext<"/s/[site]/[locale]/checkout/initialize">,
) {
  const { site, locale } = await params;
  const { store } = await getStoreAndLocale(site, locale);
  const base = await getBase();

  const destination = new URL(
    `${base}/${locale}/checkout`,
    req.nextUrl.origin,
  );

  const entries = await readCart(store.id);

  if (entries.length === 0 || checkoutMode() === "closed") {
    destination.pathname = `${base}/${locale}/cart`;

    return NextResponse.redirect(destination, 303);
  }

  const cookieStore = await cookies();
  const name = checkoutCartCookieName(store.id);
  const current = cookieStore.get(name)?.value;

  if (current && !verifyCartIdentity(current, store.id)) {
    return new Response("Checkout attempt requires recovery", {
      status: 409,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const response = NextResponse.redirect(destination, 303);
  response.headers.set("Cache-Control", "no-store");

  if (!current) {
    response.cookies.set(
      name,
      createCartIdentity(store.id),
      checkoutCartCookieOptions(
        process.env.NODE_ENV === "production",
      ),
    );
  }

  return response;
}
