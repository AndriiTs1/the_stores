"use client";

import Link from "next/link";
import {
  WishlistProvider,
  usePlatformWishlist,
} from "@/components/wishlist";
import { WishlistView } from "@/components/wishlist-view";
import type { ComponentProps } from "react";

type Labels = ComponentProps<typeof WishlistView>["labels"];

export function PlatformWishlistContent({
  locale,
  stores,
  labels,
}: {
  locale: string;
  stores: {
    slug: string;
    name: string;
    currency: string;
  }[];
  labels: Labels;
}) {
  const groups = usePlatformWishlist();

  const visible = stores.filter((store) =>
    groups.some((group) => group.storeSlug === store.slug),
  );

  if (visible.length === 0) {
    return (
      <div className="py-10 text-center">
        <p className="text-lg font-semibold">{labels.empty}</p>
        <p className="mx-auto mt-2 max-w-xs text-sm text-meta">
          {labels.emptyText}
        </p>
        <Link
          href={`/${locale}/outlet`}
          className="btn btn-accent mt-6"
        >
          {labels.browse}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {visible.map((store) => (
        <section key={store.slug}>
          <h2 className="mb-4 section-title store-name">
            {store.name}
          </h2>
          <WishlistProvider storeSlug={store.slug}>
            <WishlistView
              preview
              site={store.slug}
              locale={locale}
              base={`/s/${store.slug}`}
              currency={store.currency}
              labels={labels}
            />
          </WishlistProvider>
        </section>
      ))}
    </div>
  );
}
