import { parseIds, wishlistKey } from "./wishlist";

export type StoreWishlist = {
  storeSlug: string;
  ids: string[];
};

/**
 * Combines existing browser wishlists without changing
 * their storage format or store ownership.
 */
export function readPlatformWishlist(
  storage: Storage,
): StoreWishlist[] {
  try {
    const result: StoreWishlist[] = [];

    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith("merkliste:")) continue;

      const storeSlug = key.slice("merkliste:".length);

      if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(storeSlug)) {
        continue;
      }

      const ids = parseIds(
        storage.getItem(wishlistKey(storeSlug)),
      );

      if (ids.length > 0) {
        result.push({ storeSlug, ids });
      }
    }

    return result.sort((a, b) =>
      a.storeSlug.localeCompare(b.storeSlug),
    );
  } catch {
    return [];
  }
}

/** Maximum number of product references per server request. */
export const PLATFORM_WISHLIST_REQUEST_LIMIT = 100;

/** The shared wishlist's lookup (GET api/wishlist): `items` = "<storeSlug>:<productId>", one per saved product. */
export function wishlistQuery(groups: readonly StoreWishlist[], locale: string): string {
  const params = new URLSearchParams({ locale });
  for (const { storeSlug, ids } of groups) for (const id of ids) params.append("items", `${storeSlug}:${id}`);
  return params.toString();
}

/** The lookup's untrusted `items` back into per-store lists (normalized: slugs, ids, limits as for any input). */
export function parseWishlistItems(items: readonly string[]): StoreWishlist[] {
  const groups = new Map<string, string[]>();
  for (const item of items.slice(0, PLATFORM_WISHLIST_REQUEST_LIMIT)) {
    const at = item.indexOf(":");
    if (at <= 0) continue;
    const storeSlug = item.slice(0, at);
    groups.set(storeSlug, [...(groups.get(storeSlug) ?? []), item.slice(at + 1)]);
  }
  return normalizePlatformWishlistRequest([...groups].map(([storeSlug, ids]) => ({ storeSlug, ids })));
}

/** Validates untrusted input without modifying saved wishlists. */
export function normalizePlatformWishlistRequest(
  input: unknown,
): StoreWishlist[] {
  if (!Array.isArray(input)) return [];

  const groups = new Map<string, Set<string>>();
  let remaining = PLATFORM_WISHLIST_REQUEST_LIMIT;

  for (const entry of input.slice(0, 100)) {
    if (remaining === 0) break;
    if (!entry || typeof entry !== "object") continue;

    const { storeSlug, ids } = entry;

    if (
      typeof storeSlug !== "string" ||
      !/^[a-z0-9][a-z0-9-]{0,62}$/.test(storeSlug) ||
      !Array.isArray(ids)
    ) continue;

    const group = groups.get(storeSlug) ?? new Set<string>();

    for (const id of ids.slice(0, 100)) {
      if (remaining === 0) break;

      if (
        typeof id !== "string" ||
        id.length === 0 ||
        id.length > 64 ||
        group.has(id)
      ) continue;

      group.add(id);
      remaining--;
    }

    if (group.size > 0) groups.set(storeSlug, group);
  }

  return Array.from(groups, ([storeSlug, ids]) => ({
    storeSlug,
    ids: [...ids],
  }));
}
