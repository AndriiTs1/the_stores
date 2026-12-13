import { CHECKOUT_FIELD_LIMITS } from "./checkout-limits";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/max";

export const DEFAULT_PHONE_COUNTRY: CountryCode = "CH";

export type PhoneCountry = {
  code: CountryCode;
  name: string;
  callingCode: string;
};

export function getPhoneCountries(
  locale: string,
): PhoneCountry[] {
  const names = new Intl.DisplayNames(
    [locale],
    { type: "region" },
  );

  const collator = new Intl.Collator(locale);

  return getCountries()
    .map((code) => ({
      code,
      name: names.of(code) ?? code,
      callingCode: `+${getCountryCallingCode(code)}`,
    }))
    .sort((a, b) => collator.compare(a.name, b.name));
}

function searchKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

export function searchPhoneCountries(
  countries: readonly PhoneCountry[],
  query: string,
): PhoneCountry[] {
  const key = searchKey(query);

  if (!key) return [...countries];

  return countries.filter((country) =>
    searchKey(country.name).includes(key) ||
    country.code.toLowerCase().includes(key) ||
    country.callingCode.includes(key),
  );
}

/**
 * Empty input is allowed.
 * Valid international numbers are normalized to E.164.
 * Invalid numbers return null.
 */
export function normalizePhoneNumber(
  value: string,
  defaultCountry: CountryCode = DEFAULT_PHONE_COUNTRY,
): string | null {
  const input = value.trim();

  if (!input) return "";

  if (input.length > CHECKOUT_FIELD_LIMITS.phone) {
    return null;
  }

  const phone = parsePhoneNumberFromString(input, {
    defaultCountry,
    extract: false,
  });

  if (!phone || phone.ext || !phone.isValid()) {
    return null;
  }

  return phone.number;
}
