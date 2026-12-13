import { createHmac, hkdfSync } from "node:crypto";

type CanonicalValue =
  | null
  | boolean
  | number
  | string
  | CanonicalValue[]
  | { [key: string]: CanonicalValue };

function canonicalize(value: CanonicalValue): CanonicalValue {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value).sort().map(key => [
        key,
        canonicalize(value[key]),
      ]),
    );
  }

  if (
    typeof value === "number" &&
    !Number.isFinite(value)
  ) {
    throw new Error("INVALID_CHECKOUT_FINGERPRINT_VALUE");
  }

  return value;
}

export function createCheckoutFingerprint(
  value: CanonicalValue,
  secret = process.env.BETTER_AUTH_SECRET,
): string {
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("CHECKOUT_FINGERPRINT_NOT_CONFIGURED");
  }

  const key = Buffer.from(
    hkdfSync(
      "sha256",
      secret,
      "the-stores",
      "checkout-fingerprint:v1",
      32,
    ),
  );

  return createHmac("sha256", key)
    .update(JSON.stringify(canonicalize(value)))
    .digest("hex");
}
