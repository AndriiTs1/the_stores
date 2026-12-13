import {
  createCheckoutIdentity,
  verifyCheckoutIdentity,
  CHECKOUT_KEY_TTL,
} from "./checkout-identity";

export function checkoutCartCookieName(storeId: string) {
  return `checkout_attempt_${storeId}`;
}

export function createCartIdentity(
  storeId: string,
  secret = process.env.BETTER_AUTH_SECRET,
  now = Math.floor(Date.now() / 1000),
) {
  return createCheckoutIdentity(
    storeId,
    "cart-attempt:v1",
    secret,
    now,
  );
}

export function verifyCartIdentity(
  token: string | undefined,
  storeId: string,
  secret = process.env.BETTER_AUTH_SECRET,
  now = Math.floor(Date.now() / 1000),
) {
  return verifyCheckoutIdentity(
    token,
    storeId,
    "cart-attempt:v1",
    secret,
    now,
  );
}

export function checkoutCartCookieOptions(
  secure: boolean,
) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: CHECKOUT_KEY_TTL,
  };
}


/** A submitted attempt must match the current browser cookie. */
export function verifyBoundCartIdentity(
  submitted: string | undefined,
  cookie: string | undefined,
  storeId: string,
  secret = process.env.BETTER_AUTH_SECRET,
  now = Math.floor(Date.now() / 1000),
): string | null {
  if (!submitted || !cookie || submitted !== cookie) {
    return null;
  }

  return verifyCartIdentity(cookie, storeId, secret, now);
}
