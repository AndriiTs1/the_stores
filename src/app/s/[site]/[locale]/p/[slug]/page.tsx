import { notFound } from "next/navigation";
import { PhotoCredits, photoCredits } from "@/components/photo-credits";
import { ProductGallery } from "@/components/product-gallery";
import { WishlistButton } from "@/components/wishlist";
import { db } from "@/lib/db";
import { conditionLabels, getDict, optionLabel, optionValueLabel, tr } from "@/lib/i18n";
import { inventoryInclude, onlineStock } from "@/lib/inventory";
import { discountPercent, formatMoney } from "@/lib/money";
import { getStoreAndLocale, languageAlternates } from "@/lib/tenant";
import { addToCart } from "../../actions";
import { VariantPicker } from "./variant-picker";

async function loadProduct(site: string, rawLocale: string, slug: string) {
  const { store, locale } = await getStoreAndLocale(site, rawLocale);
  const product = await db.product.findUnique({
    where: { storeId_slug: { storeId: store.id, slug } },
    include: {
      variants: { include: inventoryInclude, orderBy: { position: "asc" } },
      seller: { select: { name: true } },
    },
  });
  if (!product || product.status !== "ACTIVE") notFound();
  return { store, locale, product };
}

export async function generateMetadata({ params }: PageProps<"/s/[site]/[locale]/p/[slug]">) {
  const { site, locale, slug } = await params;
  const { product } = await loadProduct(site, locale, slug);
  return {
    title: tr(product.title, locale),
    description: tr(product.description, locale),
    alternates: await languageAlternates(site, `/p/${slug}`),
  };
}

export default async function ProductPage({ params, searchParams }: PageProps<"/s/[site]/[locale]/p/[slug]">) {
  const { site, locale: rawLocale, slug } = await params;
  const { v } = await searchParams;
  const { store, locale, product } = await loadProduct(site, rawLocale, slug);
  const d = getDict(locale);
  const title = tr(product.title, locale);

  const variants = product.variants.map((v) => ({
    id: v.id,
    options: v.options as Record<string, string>,
    price: formatMoney(v.price, locale, store.currency),
    compareAt: v.compareAtPrice ? formatMoney(v.compareAtPrice, locale, store.currency) : null,
    discount: discountPercent(v.price, v.compareAtPrice),
    stock: onlineStock(v.inventory),
  }));
  // Variants keep the German value; the picker shows it in the page language.
  const valueLabels = Object.fromEntries(
    product.optionNames.map((name) => [
      name,
      Object.fromEntries(
        variants.map((v) => [v.options[name], optionValueLabel(product.optionValues, name, v.options[name], locale)]),
      ),
    ]),
  );

  // Every language's label of each value: a value button keeps the width of its longest translation.
  const valueVariants = Object.fromEntries(
    product.optionNames.map((name) => [
      name,
      Object.fromEntries(
        variants.map((v) => [
          v.options[name],
          store.locales.map((l) => optionValueLabel(product.optionValues, name, v.options[name], l)),
        ]),
      ),
    ]),
  );

  return (
    <div className="grid w-full gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-6 xl:grid-cols-[minmax(0,55fr)_minmax(0,45fr)] xl:gap-8">
      <div className="min-w-0 space-y-3">
        <ProductGallery
          key={product.id}
          images={product.images}
          title={title}
          locale={locale}
        />
      </div>

      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <h1 className="min-w-0 hyphens-auto break-words text-2xl font-black tracking-tight sm:text-3xl">{title}</h1>
          <WishlistButton
            productId={product.id}
            labels={{ add: d.wishlistAdd, remove: d.wishlistRemove }}
            className="-mr-2.5 -mt-1.5"
          />
        </div>
        {product.line === "PRELOVED" && product.condition && (
          <p className="mt-2">
            <span className="inline-flex rounded bg-[#ecebe8] px-2 py-0.5 text-xs font-semibold">
              <span translate="no">{d.lineSecondStory}</span> · {conditionLabels(d)[product.condition]} ·{" "}
              {d.oneOfAKind}
            </span>
          </p>
        )}
        <p className="mt-2 text-sm text-meta">{d.soldBy.replace("{name}", product.seller.name)}</p>
        <p className="mt-1 text-xs text-muted">{d.vatIncluded}</p>
        <div className="mt-6">
          <VariantPicker
            initialVariantId={typeof v === "string" ? v : undefined}
            variants={variants}
            optionNames={product.optionNames}
            optionLabels={Object.fromEntries(product.optionNames.map((n) => [n, optionLabel(n, d)]))}
            valueLabels={valueLabels}
            valueVariants={valueVariants}
            labels={{
              addToCart: d.addToCart,
              soldOut: d.soldOut,
              inStock: d.inStock,
              quantity: d.quantity,
              decrease: d.decrease,
              increase: d.increase,
              maxAvailable: d.maxAvailable,
              cartLimit: d.cartLimit,
            }}
            locale={locale}
            action={addToCart.bind(null, site, locale)}
          />
        </div>
        {product.description != null && (
          <p className="mt-8 whitespace-pre-line leading-relaxed text-muted">{tr(product.description, locale)}</p>
        )}
      </div>

      {photoCredits(product.imageCredits).length > 0 && (
        <aside className="border-t border-line pt-3 md:col-span-2">
          <PhotoCredits
            credits={photoCredits(product.imageCredits)}
            label={d.photoCredit}
          />
        </aside>
      )}
    </div>
  );
}
