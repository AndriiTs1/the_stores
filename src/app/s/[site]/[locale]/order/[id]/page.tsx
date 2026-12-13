import {
  resumeOrderPaymentWithFeedback,
  completeCheckout,
} from "../../actions";
import { ClearCheckoutDraft } from "./clear-checkout-draft";
import { getOrderPresentation } from "@/lib/order-presentation";

import { ResumePaymentForm } from "./resume-payment-form";

import { cookies } from "next/headers";
import {
  orderAccessCookieName,
  verifyOrderAccessToken,
} from "@/lib/order-access";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderSummary } from "@/components/order-summary";
import { db } from "@/lib/db";
import { getDict, optionLabel } from "@/lib/i18n";
import { formatMoney } from "@/lib/money";
import { getBase, getStoreAndLocale, languageAlternates } from "@/lib/tenant";

export async function generateMetadata({ params }: PageProps<"/s/[site]/[locale]/order/[id]">) {
  const { site, locale, id } = await params;
  return {
    title: getDict(locale).orderTitle,
    robots: { index: false },
    alternates: await languageAlternates(site, `/order/${id}`),
  };
}

export default async function OrderPage({ params }: PageProps<"/s/[site]/[locale]/order/[id]">) {
  const { site, locale: rawLocale, id } = await params;
  const { store, locale } = await getStoreAndLocale(site, rawLocale);
  const base = await getBase();
  const d = getDict(locale);

  const accessToken = (await cookies()).get(
    orderAccessCookieName(store.id, id),
  )?.value;

  if (!verifyOrderAccessToken(accessToken, store.id, id)) {
    notFound();
  }

  const order = await db.order.findFirst({ where: { id, storeId: store.id }, include: { items: true } });
  if (!order) notFound();

  const presentation = getOrderPresentation(order.status, locale);

  return (
    <div className="mx-auto max-w-2xl py-4 sm:py-8">
      {presentation.paid && order.checkoutKey && (
        <ClearCheckoutDraft
          storeId={store.id}
          checkoutKey={order.checkoutKey}
          complete={completeCheckout.bind(
            null, site, locale, order.id,
          )}
        />
      )}
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{presentation.title}</h1>
      <p className="mt-2 text-muted">
        {d.orderNumber}: <span className="font-semibold text-foreground">#{order.number}</span>
      </p>
      <p className={`mt-4 rounded-md px-4 py-3 text-sm ${presentation.paid ? "bg-green-50 text-green-800" : "bg-surface"}`}>
        {presentation.message}
      </p>

      <ul className="mt-8 space-y-2 border-y border-line py-4 text-sm">
        {order.items.map((i) => (
          <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_8rem] gap-3">
            <span className="min-w-0">
              {i.quantity} × {i.title}
              {/* Snapshot: values were saved in the shopper's language at checkout. */}
              <span className="block truncate text-xs text-muted">
                {Object.entries(i.options as Record<string, string>)
                  .map(([k, v]) => `${optionLabel(k, d)}: ${v}`)
                  .join(" · ")}
              </span>
            </span>
            <span className="num">{formatMoney(i.lineTotal, locale, order.currency)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <OrderSummary
          d={d}
          locale={locale}
          currency={order.currency}
          vatRateBp={store.vatRateBp}
          subtotal={order.subtotal}
          shipping={order.shipping}
          total={order.total}
          vatAmount={order.vatAmount}
        />
      </div>

      {(order.status === "PENDING" || order.status === "CANCELLED") && (
        <>
          {order.status === "PENDING" &&
            (
              (order.paymentProvider === "stripe" &&
                order.paymentRef) ||
              (order.paymentProvider === null &&
                !order.paymentRef &&
                order.checkoutKey &&
                order.checkoutFingerprint &&
                order.paymentOrigin &&
                order.paymentExpiresAt &&
                order.locale === locale)
            ) && (
              <ResumePaymentForm
                locale={locale}
                action={resumeOrderPaymentWithFeedback.bind(
                  null, site, locale, order.id,
                )}
              />
            )}
          <form
          method="post"
          action={`${base}/${locale}/checkout/cancel`}
          className="mt-6"
        >
          <input type="hidden" name="order" value={order.id} />
          <button type="submit" className="btn w-full sm:w-auto">
            {order.status === "PENDING"
              ? d.cancelPayment
              : d.restoreOrderCart}
          </button>
        </form>
        </>
      )}

      <Link href={`${base}/${locale}`} className="btn mt-10">
        {d.continueShopping}
      </Link>
    </div>
  );
}
