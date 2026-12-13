import { describe, expect, it } from "vitest";

import {
  DEFAULT_PHONE_COUNTRY,
  getPhoneCountries,
  searchPhoneCountries,
  normalizePhoneNumber,
} from "./phone";

describe("international phone numbers", () => {
  it("defaults to Switzerland", () => {
    expect(DEFAULT_PHONE_COUNTRY).toBe("CH");
  });

  it("allows an empty optional phone", () => {
    expect(normalizePhoneNumber("")).toBe("");
    expect(normalizePhoneNumber("   ")).toBe("");
  });

  it("normalizes a Swiss national number", () => {
    expect(normalizePhoneNumber("079 123 45 67"))
      .toBe("+41791234567");
  });

  it("normalizes a Swiss international number", () => {
    expect(normalizePhoneNumber("+41 79 123 45 67"))
      .toBe("+41791234567");
  });

  it("supports Italian numbers", () => {
    expect(normalizePhoneNumber("+39 312 345 6789"))
      .toBe("+393123456789");
  });

  it("supports Ukrainian numbers", () => {
    expect(normalizePhoneNumber("+380 67 123 4567"))
      .toBe("+380671234567");
  });

  it("supports a different default country", () => {
    expect(normalizePhoneNumber("067 123 4567", "UA"))
      .toBe("+380671234567");
  });

  it("rejects incomplete numbers", () => {
    expect(normalizePhoneNumber("+41123")).toBeNull();
  });

  it("rejects arbitrary text", () => {
    expect(normalizePhoneNumber("hello")).toBeNull();
  });

  it("rejects numbers embedded in arbitrary text", () => {
    expect(normalizePhoneNumber("Call +41791234567"))
      .toBeNull();
  });

  it("rejects extensions instead of silently losing them", () => {
    expect(normalizePhoneNumber("+41791234567 ext 123"))
      .toBeNull();
  });

  it("rejects excessively long input", () => {
    expect(normalizePhoneNumber("1".repeat(41)))
      .toBeNull();
  });
});

describe("phone country directory", () => {
  it.each(["de", "fr", "it", "en"])(
    "supports all regions in %s",
    (locale) => {
      const countries = getPhoneCountries(locale);

      expect(countries.length).toBeGreaterThan(200);
      expect(new Set(countries.map((c) => c.code)).size)
        .toBe(countries.length);

      expect(countries.find((c) => c.code === "CH"))
        .toMatchObject({ callingCode: "+41" });

      expect(countries.find((c) => c.code === "LI"))
        .toMatchObject({ callingCode: "+423" });
    },
  );

  it("localizes Switzerland", () => {
    expect(getPhoneCountries("de").find(
      (c) => c.code === "CH",
    )?.name).toBe("Schweiz");

    expect(getPhoneCountries("it").find(
      (c) => c.code === "CH",
    )?.name).toBe("Svizzera");
  });

  it("searches by country name", () => {
    expect(searchPhoneCountries(
      getPhoneCountries("en"), "Switzerland",
    ).map((c) => c.code)).toContain("CH");
  });

  it("searches by international calling code", () => {
    expect(searchPhoneCountries(
      getPhoneCountries("en"), "+380",
    ).map((c) => c.code)).toContain("UA");
  });

  it("searches by calling code without plus", () => {
    expect(searchPhoneCountries(
      getPhoneCountries("en"), "423",
    ).map((c) => c.code)).toContain("LI");
  });

  it("searches without accents", () => {
    expect(searchPhoneCountries(
      getPhoneCountries("fr"), "Etats-Unis",
    ).map((c) => c.code)).toContain("US");
  });

  it("returns no results for an unknown query", () => {
    expect(searchPhoneCountries(
      getPhoneCountries("en"), "zzzzzzzz",
    )).toEqual([]);
  });

  it("returns all countries for an empty query", () => {
    const countries = getPhoneCountries("en");

    expect(searchPhoneCountries(countries, ""))
      .toEqual(countries);
  });
});
