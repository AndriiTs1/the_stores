import { createHmac, hkdfSync } from "node:crypto";

export function createAuthThrottleKey(
  email: string,
  secret = process.env.BETTER_AUTH_SECRET,
): string {
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("AUTH_THROTTLE_NOT_CONFIGURED");
  }

  const normalized = email.toLowerCase();

  if (!normalized || normalized.length > 254) {
    throw new Error("INVALID_AUTH_THROTTLE_EMAIL");
  }

  const key = Buffer.from(
    hkdfSync(
      "sha256",
      secret,
      "the-stores",
      "auth-account-throttle:v1",
      32,
    ),
  );

  return createHmac("sha256", key)
    .update(normalized)
    .digest("hex");
}
