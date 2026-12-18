"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ProductGrid, type GridLabels } from "@/components/product-grid";
import { useWishlist } from "@/components/wishlist";
import type { ProductCardData } from "@/lib/catalog";
import { wishlistCards } from "@/app/s/[site]/[locale]/wishlist/actions";

/**
 * The saved products as cards. The ids live in this browser, so the cards are loaded after hydration;
 * a tap on a card's heart removes it here at once (the loaded cards are filtered, nothing is refetched).
 */
async function fetchPreviewCards(
  site: string,
  locale: string,
  ids: string[],
): Promise<ProductCardData[]> {
  const params = new URLSearchParams({ site, locale });
  for (const id of ids) params.append("id", id);

  const response = await fetch(
    `/api/wishlist/preview?${params}`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    throw new Error("Wishlist loading failed");
  }

  return response.json();
}

export function WishlistView({
  site,
  locale,
  base,
  currency,
  labels, preview = false,
}: {
  site: string;
  locale: string;
  base: string;
  currency: string;
  labels: GridLabels & { empty: string; emptyText: string; browse: React.ReactNode };
  preview?: boolean;
}) {
  const { ids } = useWishlist();
  const context = JSON.stringify([site, locale, preview]);
  const requestKey = JSON.stringify([context, ids]);
  const [result, setResult] = useState<{
    context: string;
    requested: string[];
    cards: ProductCardData[];
  } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const loaded = result?.context === context ? result : null;
  const missing = ids?.some(
    (id) => !loaded?.requested.includes(id),
  ) ?? false;

  useEffect(() => {
    if (!ids || !missing) return;

    let current = true;

    const request = preview
      ? fetchPreviewCards(site, locale, ids)
      : wishlistCards(site, locale, ids);

    request.then(
      (cards) => {
        if (!current) return;
        setResult({ context, requested: ids, cards });
        setFailed(null);
      },
      () => {
        if (current) setFailed(requestKey);
      },
    );

    return () => {
      current = false;
    };
  }, [ids, missing, site, locale, preview, context, requestKey, attempt]);

  if (missing && failed === requestKey) {
    const messages: Record<string, [string, string]> = {
      de: ["Favoriten konnten nicht geladen werden.", "Erneut versuchen"],
      fr: ["Impossible de charger les favoris.", "Réessayer"],
      it: ["Impossibile caricare i preferiti.", "Riprova"],
      en: ["Unable to load favourites.", "Try again"],
    };

    const [message, retry] = messages[locale] ?? messages.en;

    return (
      <div className="py-10 text-center" role="alert">
        <p className="text-sm text-meta">{message}</p>
        <button
          type="button"
          className="btn btn-ghost mt-4"
          onClick={() => {
            setFailed(null);
            setAttempt((value) => value + 1);
          }}
        >
          {retry}
        </button>
      </div>
    );
  }

  if (ids === null || missing) {
    return <p className="text-sm text-meta" aria-busy="true" />;
  }

  const shown = (loaded?.cards ?? [])
    .filter((card) => ids.includes(card.id))
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

  if (shown.length === 0) {
    return (
      <div className="py-10 text-center">
        <p className="text-lg font-semibold">{labels.empty}</p>
        <p className="mx-auto mt-2 max-w-xs text-sm text-meta">{labels.emptyText}</p>
        <Link href={`${base}/${locale}#selection`} className="btn btn-accent mt-6">
          {labels.browse}
        </Link>
      </div>
    );
  }
  return <ProductGrid preloadFirst cards={shown} moreHref={null} base={base} locale={locale} currency={currency} labels={labels} />;
}
