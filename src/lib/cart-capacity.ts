export const MAX_CART_LINES = 50;

type CartEntryIdentity = {
  v: string;
};

/**
 * Existing variants may be updated even when the cart is full.
 * A new variant requires a free cart line.
 */
export function canAddCartVariant(
  entries: readonly CartEntryIdentity[],
  variantId: string,
): boolean {
  return (
    entries.some((entry) => entry.v === variantId) ||
    entries.length < MAX_CART_LINES
  );
}

export const MAX_CART_COOKIE_BYTES = 3800;

export function fitsCartCookie(
  storeId: string,
  entries: readonly { v: string; q: number }[],
): boolean {
  const serialized =
    `cart_${storeId}=${encodeURIComponent(JSON.stringify(entries))}` +
    "; Path=/; Expires=Wed, 01 Jan 2030 00:00:00 GMT" +
    "; Max-Age=2592000; Secure; HttpOnly; SameSite=lax";

  return new TextEncoder().encode(serialized).length <= MAX_CART_COOKIE_BYTES;
}
