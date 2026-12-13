import { describe, expect, it } from "vitest";
import { getCountries } from "libphonenumber-js/max";

import {
  EUROPE_PHONE_COUNTRIES,
  EUROPE_PRIORITY_COUNTRIES,
  getEuropeanPhoneCountries,
} from "./phone-market";

import {
  normalizePhoneNumber,
  searchPhoneCountries,
} from "./phone";

describe("European phone market", () => {
  it("contains exactly 56 regions", () => {
    expect(EUROPE_PHONE_COUNTRIES).toHaveLength(56);
  });

  it("contains no duplicate country codes", () => {
    expect(new Set(EUROPE_PHONE_COUNTRIES).size)
      .toBe(EUROPE_PHONE_COUNTRIES.length);
  });

  it("uses supported phone regions", () => {
    const supported = new Set(getCountries());

    for (const code of EUROPE_PHONE_COUNTRIES) {
      expect(supported.has(code), code).toBe(true);
    }
  });

  it.each(["de", "fr", "it", "en"])(
    "preserves market coverage in %s",
    (locale) => {
      const { all, priority, remaining } =
        getEuropeanPhoneCountries(locale);

      expect(all).toHaveLength(56);
      expect(priority).toHaveLength(7);
      expect(remaining).toHaveLength(49);

      expect(new Set(all.map((c) => c.code)).size)
        .toBe(all.length);
    },
  );

  it("preserves priority order", () => {
    const { priority } =
      getEuropeanPhoneCountries("en");

    expect(priority.map((c) => c.code))
      .toEqual([...EUROPE_PRIORITY_COUNTRIES]);
  });

  it("keeps Switzerland first", () => {
    const { all } =
      getEuropeanPhoneCountries("en");

    expect(all[0]).toMatchObject({
      code: "CH",
      callingCode: "+41",
    });
  });

  it("includes Ukraine with correct code", () => {
    const { priority } =
      getEuropeanPhoneCountries("en");

    expect(priority.find((c) => c.code === "UA"))
      .toMatchObject({ callingCode: "+380" });
  });

  it.each(["de", "fr", "it", "en"])(
    "sorts remaining countries in %s",
    (locale) => {
      const { remaining } =
        getEuropeanPhoneCountries(locale);

      const names = remaining.map((c) => c.name);

      expect(names).toEqual(
        [...names].sort(
          new Intl.Collator(locale).compare,
        ),
      );
    },
  );

  it.each(["de", "fr", "it", "en"])(
    "excludes RU and BY in %s",
    (locale) => {
      const { all } =
        getEuropeanPhoneCountries(locale);

      const codes = all.map((c) => c.code);

      expect(codes).not.toContain("RU");
      expect(codes).not.toContain("BY");
    },
  );

  it("excludes non-market regions", () => {
    const { all } =
      getEuropeanPhoneCountries("en");

    const codes = all.map((c) => c.code);

    for (const code of ["US", "CA", "CN", "AU"]) {
      expect(codes).not.toContain(code);
    }
  });

  it("supports Ukrainian calling code search", () => {
    const { all } =
      getEuropeanPhoneCountries("en");

    expect(searchPhoneCountries(all, "+380")
      .map((c) => c.code)).toContain("UA");
  });

  it("preserves reusable global phone core", () => {
    expect(normalizePhoneNumber("+12025550123"))
      .toBe("+12025550123");
  });
});
