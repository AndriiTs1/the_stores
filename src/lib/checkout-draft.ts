import { CHECKOUT_FIELD_LIMITS } from "./checkout-limits";
import { COUNTRIES, SALUTATIONS, type CheckoutInput, type CheckoutFormInput } from "./validation";

/** Checkout form draft in sessionStorage, per store: survives client navigation; cleared on checkout reload or successful ordering. */
export const checkoutDraftKey = (storeId: string) => `checkout-draft:${storeId}`;

export const CHECKOUT_DEFAULTS: CheckoutInput = {
  salutation: "",
  addressDetails: "",
  email: "",
  phone: "",
  name: "",
  street: "",
  zip: "",
  city: "",
  country: "CH",
};

export const MAX_CHECKOUT_DRAFT_BYTES = 8192;

type CheckoutDraft =
  Partial<CheckoutInput & CheckoutFormInput>;

const DRAFT_FIELD_LIMITS = {
  ...CHECKOUT_FIELD_LIMITS,
  firstName: CHECKOUT_FIELD_LIMITS.name,
  lastName: CHECKOUT_FIELD_LIMITS.name,
};

function sanitizeDraft(
  value: unknown,
): CheckoutDraft | null {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return null;
  }

  return Object.fromEntries(
    Object.entries(value).filter(([key, field]) => {
      if (!Object.hasOwn(DRAFT_FIELD_LIMITS, key)) {
        return false;
      }

      if (typeof field !== "string") return false;

      const limit =
        DRAFT_FIELD_LIMITS[key as keyof typeof DRAFT_FIELD_LIMITS];

      if (field.length > limit) return false;

      if (key === "country") {
        return (COUNTRIES as readonly string[]).includes(field);
      }

      if (key === "salutation") {
        return (SALUTATIONS as readonly string[]).includes(field);
      }

      return true;
    }),
  ) as CheckoutDraft;
}

function fitsDraft(raw: string): boolean {
  return (
    raw.length <= MAX_CHECKOUT_DRAFT_BYTES &&
    new TextEncoder().encode(raw).byteLength <=
      MAX_CHECKOUT_DRAFT_BYTES
  );
}

export function readCheckoutDraft(
  key: string,
): CheckoutDraft | null {
  try {
    const raw = sessionStorage.getItem(key);

    if (raw === null) return null;

    if (!fitsDraft(raw)) {
      clearCheckoutDraft(key);
      return null;
    }

    const parsed: unknown = JSON.parse(raw);
    const sanitized = sanitizeDraft(parsed);

    if (!sanitized) {
      clearCheckoutDraft(key);
      return null;
    }

    const clean = JSON.stringify(sanitized);

    if (clean !== raw) {
      try {
        sessionStorage.setItem(key, clean);
      } catch {
        // Reading remains possible if writing is unavailable.
      }
    }

    return sanitized;
  } catch {
    clearCheckoutDraft(key);
    return null;
  }
}

export function writeCheckoutDraft(
  key: string,
  values: unknown,
): void {
  try {
    const sanitized = sanitizeDraft(values);

    if (!sanitized) {
      clearCheckoutDraft(key);
      return;
    }

    const raw = JSON.stringify(sanitized);

    if (!fitsDraft(raw)) {
      clearCheckoutDraft(key);
      return;
    }

    sessionStorage.setItem(key, raw);
  } catch {
    // Checkout remains usable without browser storage.
    clearCheckoutDraft(key);
  }
}

export function clearCheckoutDraft(key: string) {
  try {
    sessionStorage.removeItem(key);
    sessionStorage.removeItem(draftAttemptKey(key));
  } catch {}
}


/**
 * Handle a checkout reload once per browser document.
 * Client-side remounts must not clear newly entered data.
 */
const preparedDocuments = new WeakSet<Document>();

export function prepareCheckoutDraft(key: string): void {
  if (typeof document === "undefined") return;

  if (preparedDocuments.has(document)) return;

  preparedDocuments.add(document);

  const navigation = performance.getEntriesByType(
    "navigation",
  )[0] as PerformanceNavigationTiming | undefined;

  if (navigation?.type !== "reload") return;

  const initialUrl = new URL(navigation.name);

  const initialPath = initialUrl.pathname.replace(/\/+$/, "");
  const currentPath = window.location.pathname.replace(/\/+$/, "");

  if (
    initialPath.endsWith("/checkout") &&
    initialPath === currentPath
  ) {
    clearCheckoutDraft(key);
  }
}


/** Non-secret purchase identifier stored separately from draft fields. */
function draftAttemptKey(key: string): string {
  return `${key}:attempt`;
}

export function bindCheckoutDraft(
  key: string,
  attempt: string,
): void {
  if (!attempt) return;

  try {
    sessionStorage.setItem(draftAttemptKey(key), attempt);
  } catch {}
}

export function clearMatchingCheckoutDraft(
  key: string,
  attempt: string,
): boolean {
  if (!attempt) return false;

  try {
    if (sessionStorage.getItem(draftAttemptKey(key)) !== attempt) {
      return false;
    }

    sessionStorage.removeItem(key);
    sessionStorage.removeItem(draftAttemptKey(key));

    return true;
  } catch {
    return false;
  }
}
