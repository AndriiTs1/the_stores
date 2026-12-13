/**
 * Shared checkout field length limits.
 * Draft storage and order validation use the same limits,
 * while retaining their separate validation responsibilities.
 */
export const CHECKOUT_FIELD_LIMITS = {
  salutation: 2,
  addressDetails: 120,
  email: 200,
  phone: 40,
  name: 120,
  street: 200,
  zip: 4,
  city: 100,
  country: 2,
} as const;
