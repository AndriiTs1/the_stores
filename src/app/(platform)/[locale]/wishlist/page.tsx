import { notFound } from "next/navigation";
import { getDict, isLocale } from "@/lib/i18n";
import { gridLabels } from "@/components/product-grid";
import { SharedWishlistView } from "@/components/wishlist-view";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/wishlist">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return {
    title: getDict(locale).wishlist,
    robots: { index: false },
  };
}

/**
 * The shared wishlist (ADR-INDEX-022): products saved in any store on this host, together. The lists live in this
 * browser; the cards come from api/wishlist after hydration.
 */
export default async function PlatformWishlistPage({
  params,
}: PageProps<"/[locale]/wishlist">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const d = getDict(locale);

  return (
    <main className="container-page flex-1 py-6 md:py-10">
      <h1 className="mb-6 page-title">
        {d.wishlist}
      </h1>
      <SharedWishlistView
        locale={locale}
        browseHref={`/${locale}/outlet`}
        labels={{
          ...gridLabels(d),
          empty: d.wishlistEmpty,
          emptyText: d.wishlistEmptyText,
          browse: d.ourSelection,
          loadFailed: d.wishlistLoadFailed,
          retry: d.wishlistRetry,
        }}
      />
    </main>
  );
}
