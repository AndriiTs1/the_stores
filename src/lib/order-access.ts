import {
  createHmac,
  hkdfSync,
  timingSafeEqual,
} from "node:crypto";

export const ORDER_ACCESS_MAX_AGE = 30 * 24 * 60 * 60;

function signingKey(secret: string | undefined) {
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("ORDER_ACCESS_SECRET_NOT_CONFIGURED");
  }

  return Buffer.from(
    hkdfSync(
      "sha256",
      secret,
      "the-stores",
      "order-access:v1",
      32,
    ),
  );
}

function signature(
  storeId: string,
  orderId: string,
  expiresAt: number,
  secret: string | undefined,
) {
  return createHmac("sha256", signingKey(secret))
    .update(JSON.stringify([
      "order-access:v1",
      storeId,
      orderId,
      expiresAt,
    ]))
    .digest("base64url");
}

export function createOrderAccessToken(
  storeId: string,
  orderId: string,
  secret = process.env.BETTER_AUTH_SECRET,
  now = Math.floor(Date.now() / 1000),
) {
  if (!storeId || !orderId || !Number.isSafeInteger(now) || now < 0) {
    throw new Error("INVALID_ORDER_ACCESS_SCOPE");
  }

  const expiresAt = now + ORDER_ACCESS_MAX_AGE;

  return `${expiresAt}.${signature(
    storeId,
    orderId,
    expiresAt,
    secret,
  )}`;
}

export function verifyOrderAccessToken(
  token: string | undefined,
  storeId: string,
  orderId: string,
  secret = process.env.BETTER_AUTH_SECRET,
  now = Math.floor(Date.now() / 1000),
): boolean {
  if (
    !token ||
    token.length > 80 ||
    !storeId ||
    !orderId ||
    !Number.isSafeInteger(now) ||
    now < 0
  ) return false;

  const match = /^(\d{1,15})\.([A-Za-z0-9_-]{43})$/.exec(token);

  if (!match) return false;

  const expiresAt = Number(match[1]);

  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= now ||
    expiresAt > now + ORDER_ACCESS_MAX_AGE
  ) return false;

  try {
    const expected = signature(
      storeId,
      orderId,
      expiresAt,
      secret,
    );

    return timingSafeEqual(
      Buffer.from(match[2], "ascii"),
      Buffer.from(expected, "ascii"),
    );
  } catch {
    return false;
  }
}

export function orderAccessCookieName(
  storeId: string,
  orderId: string,
) {
  const scope = createHmac("sha256", "order-cookie-name:v1")
    .update(JSON.stringify([storeId, orderId]))
    .digest("hex");

  return `order-access-${scope}`;
}

export function orderAccessCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: ORDER_ACCESS_MAX_AGE,
  };
}

/** Validate signing configuration before reserving stock. */
export function assertOrderAccessConfigured() {
  signingKey(process.env.BETTER_AUTH_SECRET);
}
