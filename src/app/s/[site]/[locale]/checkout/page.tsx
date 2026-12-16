import { redirect } from "next/navigation";
import { OrderSummary } from "@/components/order-summary";
import { getCartLines, type CartLine } from "@/lib/cart";
import { getDict, optionLabel, type Dict } from "@/lib/i18n";
import { computeCart, formatMoney } from "@/lib/money";
import { checkoutMode } from "@/lib/payments";
import { getBase, getStoreAndLocale, languageAlternates } from "@/lib/tenant";
import { checkoutDraftKey } from "@/lib/checkout-draft";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import {
  orderAccessCookieName,
  verifyOrderAccessToken,
} from "@/lib/order-access";
import {
  checkoutCartCookieName,
  verifyCartIdentity,
} from "@/lib/checkout-cart-identity";
import { placeOrderWithIdentity } from "../actions";
import { CheckoutForm } from "./checkout-form";
import { getDeliveryMarket } from "@/lib/delivery-market";
import { ProductImage } from "@/components/product-image";

export async function generateMetadata({ params }: PageProps<"/s/[site]/[locale]/checkout">) {
  const { site, locale } = await params;
  return {
    title: getDict(locale).checkout,
    robots: { index: false },
    alternates: await languageAlternates(site, "/checkout"),
  };
}

export default async function CheckoutPage({ params }: PageProps<"/s/[site]/[locale]/checkout">) {
  const { site, locale: rawLocale } = await params;
  const { store, locale } = await getStoreAndLocale(site, rawLocale);
  const base = await getBase();
  const d = getDict(locale);
  const mode = checkoutMode();

  const lines = await getCartLines(store.id, locale);
  if (lines.length === 0) {
    const cookieStore = await cookies();
    const identity = cookieStore.get(
      checkoutCartCookieName(store.id),
    )?.value;

    const key = verifyCartIdentity(identity, store.id);

    if (key) {
      const existing = await db.order.findUnique({
        where: {
          storeId_checkoutKey: {
            storeId: store.id,
            checkoutKey: key,
          },
        },
        select: { id: true },
      });

      if (
        existing &&
        verifyOrderAccessToken(
          cookieStore.get(
            orderAccessCookieName(store.id, existing.id),
          )?.value,
          store.id,
          existing.id,
        )
      ) {
        redirect(`${base}/${locale}/order/${existing.id}`);
      }
    }

    redirect(`${base}/${locale}/cart`);
  }
  const totals = computeCart(lines, store);
  const checkoutIdentity =
    (await cookies()).get(
      checkoutCartCookieName(store.id),
    )?.value ?? "";

  if (
    mode !== "closed" &&
    !verifyCartIdentity(checkoutIdentity, store.id)
  ) {
    redirect(`${base}/${locale}/checkout/initialize`);
  }
  const currentCheckoutKey = verifyCartIdentity(
    checkoutIdentity, store.id,
  );

  if (currentCheckoutKey) {
    const existingOrder = await db.order.findUnique({
      where: {
        storeId_checkoutKey: {
          storeId: store.id,
          checkoutKey: currentCheckoutKey,
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (existingOrder) {
      const accessToken = (await cookies()).get(
        orderAccessCookieName(store.id, existingOrder.id),
      )?.value;

      if (verifyOrderAccessToken(
        accessToken, store.id, existingOrder.id,
      )) {
        redirect(`${base}/${locale}/order/${existingOrder.id}`);
      }

      redirect(`${base}/${locale}/cart`);
    }
  }

  const fmt = (n: number) => formatMoney(n, locale, store.currency);
  const financialSummary = (
    <OrderSummary
      variant="premium"
      showHeading={false}
      shippingMethodInfo={d.shippingMethodInfo}
      d={d}
      locale={locale}
      currency={store.currency}
      vatRateBp={store.vatRateBp}
      {...totals}
    />
  );
  const summary = (
    <>
      <details className="group/items min-w-0 rounded-xl border border-line">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl p-3 text-sm font-medium focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-meta [&::-webkit-details-marker]:hidden">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-surface">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-6 shrink-0"
          >
            <path d="M5 7h14l1 14H4L5 7Z" />
            <path d="M9 9V6a3 3 0 0 1 6 0v3" />
          </svg>
          </span>

          <span className="min-w-0 flex-1">
            <span className="block font-semibold">
              {d.cart}
            </span>
            <span className="mt-1 block text-xs text-muted">
              {d.quantity}: {totals.count}
            </span>
          </span>

          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            className="size-4 shrink-0 text-muted transition-transform group-open/items:rotate-180"
          >
            <path d="m4 6 4 4 4-4" />
          </svg>
        </summary>

        <div className="max-h-[min(320px,40svh)] overflow-y-auto overscroll-contain border-t border-line px-3 pt-3 pb-4 xl:max-h-[min(200px,25svh)]">
          <LineList lines={lines} d={d} fmt={fmt} />
        </div>
      </details>

      {financialSummary}
    </>
  );

  return (
    <div className="mx-auto grid w-full max-w-[1440px] gap-6 xl:grid-cols-[minmax(0,840px)_440px] xl:grid-rows-[auto_1fr] xl:justify-center xl:gap-x-8 xl:gap-y-6 content-start items-start min-h-[calc(100svh-var(--header-h,108px)-56px-env(safe-area-inset-bottom)-56px)] sm:min-h-[calc(100svh-var(--header-h,108px)-56px-env(safe-area-inset-bottom)-64px)] md:min-h-[calc(100svh-var(--header-h,108px)-80px)]">
      <h1 className="text-[22px] font-bold leading-tight tracking-tight xl:col-start-1 xl:row-start-1">{d.checkout}</h1>

      {/* Phone and tablet: one expandable order summary. */}
      <details className="group/mobile min-w-0 rounded-xl border border-line bg-background xl:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 py-3 min-[360px]:gap-3 min-[360px]:px-4 text-sm font-semibold focus:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-meta [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 items-center gap-1.5 min-[360px]:gap-2">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-4 shrink-0 min-[360px]:size-5"
            >
              <path d="M5 7h14l1 14H4L5 7Z" />
              <path d="M9 9V6a3 3 0 0 1 6 0v3" />
            </svg>

            <span className="min-w-0 [overflow-wrap:anywhere]">
              {d.summary} ({totals.count})
            </span>
          </span>

          <span className="flex shrink-0 items-center gap-1 min-[360px]:gap-2">
            <span className="whitespace-nowrap tabular-nums">
              {fmt(totals.total)}
            </span>

            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              className="size-4 shrink-0 text-muted transition-transform group-open/mobile:rotate-180"
            >
              <path
                d="M4 6l4 4 4-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </summary>

        <div className="min-w-0 space-y-4 border-t border-line px-4 pb-4 pt-3">
          <div className="max-h-[min(320px,40svh)] overflow-y-auto overscroll-contain border-b border-line pb-3">
            <LineList lines={lines} d={d} fmt={fmt} />
          </div>

          {financialSummary}
        </div>
      </details>

      <CheckoutForm
        action={placeOrderWithIdentity.bind(
          null,
          site,
          locale,
          checkoutIdentity,
        )}
        draftKey={checkoutDraftKey(store.id)}
        draftAttempt={verifyCartIdentity(
          checkoutIdentity, store.id,
        ) ?? ""}
        locale={locale}
        labels={{
          contact: d.checkoutPersonalDetails,
          salutation: d.checkoutSalutation,
          salutationNone: d.checkoutSalutationNone,
          salutationMr: d.checkoutSalutationMr,
          salutationMs: d.checkoutSalutationMs,
          addressDetails: d.checkoutAddressDetails,
          shipping: d.checkoutShippingAddress,
          securePaymentInfo: d.securePaymentInfo,
          email: d.email,
          phone: d.checkoutPhoneOptional,
          name: d.name,
          address: d.address,
          zip: d.zip,
          city: d.city,
          country: d.country,
          submit: mode === "closed" ? d.ordersClosed : `${mode === "test" ? d.confirmOrder : d.payNow} · ${fmt(totals.total)}`,
        }}
        countries={getDeliveryMarket(locale).all}
        closed={mode === "closed"}
        paymentMode={mode}
      />

      {/* Desktop: summary in a sticky column on the right. */}
      <aside className="hidden h-fit min-w-0 space-y-6 rounded-2xl border border-line bg-background p-7 xl:col-start-2 xl:row-start-1 xl:row-span-2 xl:sticky xl:top-[calc(var(--header-h,108px)+16px)] xl:block">
        <h2 className="font-sans text-[22px] font-semibold leading-tight tracking-tight">{d.summary}</h2>
        {summary}
      </aside>
    </div>
  );
}

function LineList({
  lines,
  d,
  fmt,
}: {
  lines: CartLine[];
  d: Dict;
  fmt: (n: number) => string;
}) {
  return (
    <ul className="min-w-0 divide-y divide-line">
      {lines.map((l) => (
        <li
          key={l.variantId}
          className="grid min-w-0 grid-cols-[48px_minmax(0,1fr)] items-start gap-x-3 gap-y-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-[60px_minmax(0,1fr)]"
        >
          <div className="row-span-2 min-w-0">
            <ProductImage
              src={l.image}
              title={l.title}
              sizes="(min-width: 640px) 60px, 48px"
              className="[&_img]:object-contain"
            />
          </div>

          <div className="min-w-0">
            <p className="text-sm font-semibold leading-snug [overflow-wrap:anywhere]">
              {l.title}
            </p>

            {Object.keys(l.options).length > 0 && (
              <p className="mt-1 text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">
                {Object.entries(l.options)
                  .map(([k, v]) => `${optionLabel(k, d)}: ${v}`)
                  .join(" · ")}
              </p>
            )}
          </div>

          <div className="col-start-2 flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="text-xs text-muted">
              {d.quantity}: {l.quantity}
            </span>

            <span className="ml-auto min-w-0 max-w-full text-right text-sm font-semibold tabular-nums [overflow-wrap:anywhere]">
              {fmt(l.lineTotal)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
