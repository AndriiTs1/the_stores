"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ProductGrid, type GridLabels } from "@/components/product-grid";
import { useWishlist, WishlistProvider } from "@/components/wishlist";
import { usePlatformWishlist, useWishlistCards } from "@/components/wishlist-cards";

export type WishlistLabels = GridLabels & {
  empty: string;
  emptyText: string;
  browse: ReactNode;
  loadFailed: string;
  retry: string;
};

/**
 * The saved products as cards. The ids live in this browser, so the cards are loaded after hydration (api/wishlist,
 * the same lookup as the shared wishlist and its counters); a tap on a card's heart removes it here at once.
 */
export function WishlistView({
  site,
  locale,
  base,
  currency,
  labels,
}: {
  site: string;
  locale: string;
  base: string;
  currency: string;
  labels: WishlistLabels;
}) {
  const { ids } = useWishlist();
  const { status, groups, retry } = useWishlistCards(ids && [{ storeSlug: site, ids }], locale);

  if (status === "failed") return <LoadFailed labels={labels} retry={retry} />;
  if (status === "loading") return <p className="text-sm text-meta" aria-busy="true" />;

  const cards = groups[0]?.cards ?? [];
  if (cards.length === 0) return <Empty labels={labels} href={`${base}/${locale}#selection`} />;
  return <ProductGrid preloadFirst cards={cards} moreHref={null} base={base} locale={locale} currency={currency} labels={labels} />;
}

/**
 * The shared wishlist (ADR-INDEX-022): the saved products of every store on this host, one section per store, each
 * with its own list (a heart removes from that store's list) and links into that store.
 */
export function SharedWishlistView({
  locale,
  browseHref,
  labels,
}: {
  locale: string;
  browseHref: string;
  labels: WishlistLabels;
}) {
  const { status, groups, retry } = useWishlistCards(usePlatformWishlist(), locale);

  if (status === "failed") return <LoadFailed labels={labels} retry={retry} />;
  if (status === "loading") return <p className="text-sm text-meta" aria-busy="true" />;
  if (groups.length === 0) return <Empty labels={labels} href={browseHref} />;

  return (
    <div className="space-y-10">
      {groups.map((group) => (
        <section key={group.storeSlug} aria-labelledby={`wishlist-${group.storeSlug}`}>
          <h2 id={`wishlist-${group.storeSlug}`} className="mb-4 section-title store-name">
            {group.storeName}
          </h2>
          <WishlistProvider storeSlug={group.storeSlug}>
            <ProductGrid
              cards={group.cards}
              moreHref={null}
              base={`/s/${group.storeSlug}`}
              locale={group.locale}
              currency={group.currency}
              labels={labels}
            />
          </WishlistProvider>
        </section>
      ))}
    </div>
  );
}

function Empty({ labels, href }: { labels: WishlistLabels; href: string }) {
  return (
    <div className="py-10 text-center">
      <p className="text-lg font-semibold">{labels.empty}</p>
      <p className="mx-auto mt-2 max-w-xs text-sm text-meta">{labels.emptyText}</p>
      <Link href={href} className="btn btn-accent mt-6">
        {labels.browse}
      </Link>
    </div>
  );
}

function LoadFailed({ labels, retry }: { labels: WishlistLabels; retry: () => void }) {
  return (
    <div className="py-10 text-center" role="alert">
      <p className="text-sm text-meta">{labels.loadFailed}</p>
      <button type="button" className="btn btn-ghost mt-4" onClick={retry}>
        {labels.retry}
      </button>
    </div>
  );
}
