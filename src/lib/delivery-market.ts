import {
  EUROPE_COUNTRIES,
  getEuropeanCountries,
  type EuropeanCountry,
  type EuropeanCountryCode,
} from "./country-registry";

/**
 * Current checkout delivery coverage.
 * Future store-specific configuration must be
 * validated on the server.
 */
export const DEFAULT_DELIVERY_COUNTRIES = [
  "CH",
  "LI",
] as const satisfies readonly EuropeanCountryCode[];

export type DeliveryCountry = EuropeanCountry & {
  available: boolean;
};

export function isDeliveryCountryAvailable(
  code: string,
  enabledCountries: readonly EuropeanCountryCode[] =
    DEFAULT_DELIVERY_COUNTRIES,
): boolean {
  return (
    EUROPE_COUNTRIES.some((country) => country === code) &&
    enabledCountries.some((country) => country === code)
  );
}

export function getDeliveryMarket(
  locale: string,
  enabledCountries: readonly EuropeanCountryCode[] =
    DEFAULT_DELIVERY_COUNTRIES,
) {
  const { priority, remaining } =
    getEuropeanCountries(locale);

  const enrich = (
    country: EuropeanCountry,
  ): DeliveryCountry => ({
    ...country,
    available: isDeliveryCountryAvailable(
      country.code,
      enabledCountries,
    ),
  });

  const priorityCountries = priority.map(enrich);
  const remainingCountries = remaining.map(enrich);

  const all = [
    ...priorityCountries,
    ...remainingCountries,
  ];

  return {
    priority: priorityCountries,
    remaining: remainingCountries,
    all,
    available: all.filter((c) => c.available),
    unavailable: all.filter((c) => !c.available),
  };
}
