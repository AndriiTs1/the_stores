import {
  describe,
  expect,
  it,
} from "vitest";

import {
  EUROPE_COUNTRIES,
  EUROPE_PRIORITY_COUNTRIES,
  getEuropeanCountries,
  searchEuropeanCountries,
} from "./country-registry";

import {
  EUROPE_PHONE_COUNTRIES,
  getEuropeanPhoneCountries,
} from "./phone-market";

describe("European country registry", () => {
  it("contains 56 unique market regions", () => {
    expect(EUROPE_COUNTRIES).toHaveLength(56);
    expect(new Set(EUROPE_COUNTRIES).size).toBe(56);
  });

  it("preserves the approved market policy", () => {
    expect(EUROPE_COUNTRIES).toContain("UA");
    expect(EUROPE_COUNTRIES).not.toContain("RU");
    expect(EUROPE_COUNTRIES).not.toContain("BY");
  });

  it("preserves the existing phone market", () => {
    expect(EUROPE_PHONE_COUNTRIES)
      .toEqual(EUROPE_COUNTRIES);
  });

  it.each(["de", "fr", "it", "en"])(
    "localizes and groups countries in %s",
    (locale) => {
      const { all, priority, remaining } =
        getEuropeanCountries(locale);

      expect(all).toHaveLength(56);
      expect(priority).toHaveLength(7);
      expect(remaining).toHaveLength(49);

      expect(priority.map((c) => c.code))
        .toEqual([...EUROPE_PRIORITY_COUNTRIES]);

      expect(remaining.map((c) => c.name))
        .toEqual(
          remaining.map((c) => c.name)
            .sort(new Intl.Collator(locale).compare),
        );

      expect(all.map((c) => c.code))
        .toEqual(
          getEuropeanPhoneCountries(locale)
            .all.map((c) => c.code),
        );
    },
  );

  it("supports country name search", () => {
    const { all } = getEuropeanCountries("en");

    expect(searchEuropeanCountries(all, "Ukraine"))
      .toEqual([{ code: "UA", name: "Ukraine" }]);
  });

  it("supports country code search", () => {
    const { all } = getEuropeanCountries("en");

    expect(searchEuropeanCountries(all, "CH")
      .map((c) => c.code)).toContain("CH");
  });

  it("supports accent-insensitive search", () => {
    const { all } = getEuropeanCountries("fr");

    expect(searchEuropeanCountries(all, "grece")
      .map((c) => c.code)).toContain("GR");
  });

  it("returns all regions for empty search", () => {
    const { all } = getEuropeanCountries("en");

    expect(searchEuropeanCountries(all, " "))
      .toEqual(all);
  });

  it("returns no matches for unknown search", () => {
    const { all } = getEuropeanCountries("en");

    expect(searchEuropeanCountries(all, "zzzz"))
      .toEqual([]);
  });
});
