/**
 * Shared European market directory.
 * Includes territories and transcontinental regions.
 * Market coverage does not imply shipping availability.
 */

export const EUROPE_PRIORITY_COUNTRIES = [
  "CH", "LI", "IT", "DE", "FR", "AT", "UA",
] as const;

export const EUROPE_COUNTRIES = [
  "AL", "AD", "AM", "AT", "AZ",
  "BE", "BA", "BG",
  "HR", "CY", "CZ",
  "DK", "EE", "FI", "FR",
  "GE", "DE", "GR",
  "HU", "IS", "IE", "IT",
  "KZ", "XK",
  "LV", "LI", "LT", "LU",
  "MT", "MD", "MC", "ME",
  "NL", "MK", "NO",
  "PL", "PT", "RO",
  "SM", "RS", "SK", "SI",
  "ES", "SE", "CH",
  "TR", "UA", "GB", "VA",
  "AX", "FO", "GG", "GI",
  "IM", "JE", "SJ",
] as const;

export type EuropeanCountryCode =
  (typeof EUROPE_COUNTRIES)[number];

export type EuropeanCountry = {
  code: EuropeanCountryCode;
  name: string;
};

export function getEuropeanCountries(locale: string) {
  const names = new Intl.DisplayNames(
    [locale],
    { type: "region" },
  );

  const collator = new Intl.Collator(locale);

  const countries: EuropeanCountry[] =
    EUROPE_COUNTRIES.map((code) => ({
      code,
      name: names.of(code) ?? code,
    }));

  const byCode = new Map(
    countries.map((country) => [
      country.code,
      country,
    ]),
  );

  const priority = EUROPE_PRIORITY_COUNTRIES
    .map((code) => byCode.get(code))
    .filter(
      (country): country is EuropeanCountry =>
        country !== undefined,
    );

  const priorityCodes = new Set(
    priority.map((country) => country.code),
  );

  const remaining = countries
    .filter(
      (country) => !priorityCodes.has(country.code),
    )
    .sort((a, b) =>
      collator.compare(a.name, b.name),
    );

  return {
    priority,
    remaining,
    all: [...priority, ...remaining],
  };
}

function searchKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

export function searchEuropeanCountries<
  T extends EuropeanCountry,
>(
  countries: readonly T[],
  query: string,
): T[] {
  const key = searchKey(query);

  if (!key) return [...countries];

  return countries.filter((country) =>
    searchKey(country.name).includes(key) ||
    country.code.toLowerCase().includes(key),
  );
}
