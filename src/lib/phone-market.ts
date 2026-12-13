import {
  EUROPE_COUNTRIES,
  EUROPE_PRIORITY_COUNTRIES,
} from "./country-registry";

export { EUROPE_PRIORITY_COUNTRIES };

export const EUROPE_PHONE_COUNTRIES =
  EUROPE_COUNTRIES;

import type { CountryCode } from "libphonenumber-js";
import { parsePhoneNumberFromString } from "libphonenumber-js/max";

import {
  getPhoneCountries,
  normalizePhoneNumber,
  type PhoneCountry,
} from "./phone";



/**
 * European phone market configuration.
 * Includes European territories and
 * transcontinental market regions.
 *
 * RU and BY are excluded by market policy.
 * Phone coverage is independent of shipping.
 */


const allowedCountries = new Set<CountryCode>(
  EUROPE_PHONE_COUNTRIES,
);

export function getEuropeanPhoneCountries(
  locale: string,
): {
  priority: PhoneCountry[];
  remaining: PhoneCountry[];
  all: PhoneCountry[];
} {
  const available = getPhoneCountries(locale)
    .filter((country) =>
      allowedCountries.has(country.code),
    );

  const byCode = new Map(
    available.map((country) => [
      country.code,
      country,
    ]),
  );

  const priority = EUROPE_PRIORITY_COUNTRIES
    .map((code) => byCode.get(code))
    .filter(
      (country): country is PhoneCountry =>
        country !== undefined,
    );

  const priorityCodes = new Set(
    priority.map((country) => country.code),
  );

  const remaining = available.filter(
    (country) => !priorityCodes.has(country.code),
  );

  return {
    priority,
    remaining,
    all: [...priority, ...remaining],
  };
}


/**
 * Checkout phone coverage is independent of delivery coverage.
 * Preserve the global normalization core for other applications.
 */
export function normalizeCheckoutPhone(
  value: string,
): string | null {
  const normalized = normalizePhoneNumber(value);

  if (normalized === null || normalized === "") {
    return normalized;
  }

  const phone = parsePhoneNumberFromString(normalized);

  if (!phone?.country || !allowedCountries.has(phone.country)) {
    return null;
  }

  return normalized;
}
