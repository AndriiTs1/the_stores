import { NextResponse, type NextRequest } from "next/server";
import { getProductCards, type ProductCardData } from "@/lib/catalog";
import { isLocale } from "@/lib/i18n";
import { parseWishlistItems } from "@/lib/platform-wishlist";
import { findStore } from "@/lib/tenant";

export const dynamic = "force-dynamic";

/** Product ids come from this browser's lists: never cached or indexed. */
const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

export type WishlistStoreCards = {
  storeSlug: string;
  storeName: string;
  currency: string;
  locale: string;
  cards: ProductCardData[];
};

/**
 * The shared wishlist (ADR-INDEX-022): cards for the saved products of every store, grouped by store, in the
 * lists' order. A GET read like a page: each store is resolved as its pages are (findStore: a store by slug, a
 * demo storefront only with demo access and never to a server action), only active products of that very store
 * are returned, unknown stores and removed or hidden products simply drop out. Nothing is written.
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const locale = params.get("locale") ?? "";
  if (!isLocale(locale)) {
    return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400, headers });
  }

  const groups: WishlistStoreCards[] = [];
  for (const { storeSlug, ids } of parseWishlistItems(params.getAll("items"))) {
    const store = await findStore(storeSlug);
    if (!store) continue;
    const storeLocale = store.locales.includes(locale) ? locale : store.defaultLocale;
    const { cards } = await getProductCards(store.id, storeLocale, { id: { in: ids } }, ids.length);
    const byId = new Map(cards.map((card) => [card.id, card]));
    groups.push({
      storeSlug,
      storeName: store.name,
      currency: store.currency,
      locale: storeLocale,
      cards: ids.flatMap((id) => byId.get(id) ?? []),
    });
  }

  return NextResponse.json({ groups }, { headers });
}
