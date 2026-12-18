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
