const DEFAULT_RETURN = "/platform";

/** A store's account page (/s/<slug>/<locale>/account) or the platform's (/<locale>/account), exactly. */
const ACCOUNT_PATH =
  /^(?:\/s\/[a-z0-9][a-z0-9-]*)?\/(?:de|fr|it|en)\/account$/;

export function resolveLoginReturn(
  value: unknown,
): string {
  if (typeof value !== "string") {
    return DEFAULT_RETURN;
  }

  if (value.length > 512 || /[\s\\]/.test(value)) {
    return DEFAULT_RETURN;
  }

  if (!ACCOUNT_PATH.test(value)) {
    return DEFAULT_RETURN;
  }

  return value;
}
