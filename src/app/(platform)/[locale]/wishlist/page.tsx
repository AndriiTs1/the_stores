import { notFound } from "next/navigation";
import { getDict, isLocale } from "@/lib/i18n";
import { gridLabels } from "@/components/product-grid";
import { PlatformWishlistContent } from "./content";
import { wishlistPreviewStores } from "./actions";

export const dynamic = "force-dynamic";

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

export default async function PlatformWishlistPage({
  params,
}: PageProps<"/[locale]/wishlist">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const d = getDict(locale);
  const stores = await wishlistPreviewStores(locale);

  return (
    <main className="container-page flex-1 py-6 md:py-10">
      <h1 className="mb-6 page-title">
        {d.wishlist}
      </h1>
      <PlatformWishlistContent
        locale={locale}
        stores={stores}
        labels={{
          ...gridLabels(d),
          empty: d.wishlistEmpty,
          emptyText: d.wishlistEmptyText,
          browse: d.ourSelection,
        }}
      />
    </main>
  );
}
