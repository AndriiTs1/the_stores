import { getCartLines } from "@/lib/cart";
import { getDict } from "@/lib/i18n";
import { getBase, getStoreAndLocale, languageAlternates } from "@/lib/tenant";
import { updateCartLine, updateCartLineForm } from "../actions";
import { checkoutMode } from "@/lib/payments";
import { CartView } from "./cart-view";

export async function generateMetadata({ params }: PageProps<"/s/[site]/[locale]/cart">) {
  const { site, locale } = await params;
  return {
    title: getDict(locale).cart,
    robots: { index: false },
    alternates: await languageAlternates(site, "/cart"),
  };
}

export default async function CartPage({ params, searchParams }: PageProps<"/s/[site]/[locale]/cart">) {
  const { site, locale: rawLocale } = await params;
  const { store, locale } = await getStoreAndLocale(site, rawLocale);
  const base = await getBase();
  const lines = await getCartLines(store.id, locale);
  const { error } = await searchParams;
  const d = getDict(locale);

  return (
    <div className="min-h-[calc(100svh-var(--header-h,108px)-56px-env(safe-area-inset-bottom)-56px)] sm:min-h-[calc(100svh-var(--header-h,108px)-56px-env(safe-area-inset-bottom)-64px)] md:min-h-[calc(100svh-var(--header-h,108px)-80px)]">
      {error === "cartLimit" && (
        <p
          role="alert"
          className="mb-4 rounded-lg border border-accent/30 bg-accent/5 p-4 text-sm"
        >
          {d.cartRestoreLimit}
        </p>
      )}
      <CartView
        initialLines={lines}
        locale={locale}
        base={base}
        currency={store.currency}
        pricing={{
          shippingFlat: store.shippingFlat,
          freeShippingFrom: store.freeShippingFrom,
          vatRateBp: store.vatRateBp,
        }}
        d={d}
        closed={checkoutMode() === "closed"}
        update={updateCartLine.bind(null, site, locale)}
        formAction={updateCartLineForm.bind(null, site, locale)}
      />
    </div>
  );
}
