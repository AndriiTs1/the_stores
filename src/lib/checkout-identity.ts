import {
  createHmac,
  hkdfSync,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

export const CHECKOUT_KEY_TTL = 24 * 60 * 60;

function signingKey(secret: string | undefined) {
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("CHECKOUT_IDENTITY_NOT_CONFIGURED");
  }

  return Buffer.from(
    hkdfSync(
      "sha256",
      secret,
      "the-stores",
      "checkout-identity:v1",
      32,
    ),
  );
}

function sign(
  storeId: string,
  ownerId: string,
  payload: string,
  secret: string | undefined,
) {
  return createHmac("sha256", signingKey(secret))
    .update(JSON.stringify([
      "checkout-identity:v1",
      storeId,
      ownerId,
      payload,
    ]))
    .digest("base64url");
}

export function createCheckoutIdentity(
  storeId: string,
  ownerId: string,
  secret = process.env.BETTER_AUTH_SECRET,
  now = Math.floor(Date.now() / 1000),
) {
  if (
    !storeId ||
    !ownerId ||
    !Number.isSafeInteger(now) ||
    now < 0
  ) {
    throw new Error("INVALID_CHECKOUT_SCOPE");
  }

  const key = randomUUID();
  const expiresAt = now + CHECKOUT_KEY_TTL;
  const payload = `${key}.${expiresAt}`;

  return `${payload}.${sign(
    storeId, ownerId, payload, secret,
  )}`;
}

export function verifyCheckoutIdentity(
  token: string | undefined,
  storeId: string,
  ownerId: string,
  secret = process.env.BETTER_AUTH_SECRET,
  now = Math.floor(Date.now() / 1000),
): string | null {
  if (
    !token ||
    token.length > 100 ||
    !storeId ||
    !ownerId ||
    !Number.isSafeInteger(now) ||
    now < 0
  ) return null;

  const match = /^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.([0-9]{1,15})\.([A-Za-z0-9_-]{43})$/.exec(token);

  if (!match) return null;

  const [, key, expiry, signature] = match;
  const expiresAt = Number(expiry);

  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= now ||
    expiresAt > now + CHECKOUT_KEY_TTL
  ) return null;

  try {
    const expected = sign(
      storeId,
      ownerId,
      `${key}.${expiry}`,
      secret,
    );

    return timingSafeEqual(
      Buffer.from(signature, "ascii"),
      Buffer.from(expected, "ascii"),
    ) ? key : null;
  } catch {
    return null;
  }
}
