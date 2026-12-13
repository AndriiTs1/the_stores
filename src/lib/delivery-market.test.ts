import { describe, expect, it } from "vitest";

import {
  DEFAULT_DELIVERY_COUNTRIES,
  getDeliveryMarket,
  isDeliveryCountryAvailable,
} from "./delivery-market";

import { COUNTRIES, checkoutSchema } from "./validation";
import { EUROPE_COUNTRIES } from "./country-registry";

describe("European delivery market", () => {
  it("matches current checkout validation", () => {
    expect(DEFAULT_DELIVERY_COUNTRIES)
      .toEqual(COUNTRIES);
  });

  it.each(["de", "fr", "it", "en"])(
    "preserves delivery coverage in %s",
    (locale) => {
      const market = getDeliveryMarket(locale);

      expect(market.all).toHaveLength(56);
      expect(market.available).toHaveLength(2);
      expect(market.unavailable).toHaveLength(54);

      expect(market.priority).toHaveLength(7);
      expect(market.remaining).toHaveLength(49);
    },
  );

  it.each(["CH", "LI"])(
    "allows current delivery to %s",
    (code) => {
      expect(isDeliveryCountryAvailable(code))
        .toBe(true);
    },
  );

  it.each(["IT", "DE", "FR", "AT", "UA"])(
    "does not enable unconfigured delivery to %s",
    (code) => {
      expect(isDeliveryCountryAvailable(code))
        .toBe(false);
    },
  );

  it.each(["RU", "BY", "US", "ZZ", ""])(
    "rejects unsupported destination %s",
    (code) => {
      expect(isDeliveryCountryAvailable(code))
        .toBe(false);
    },
  );

  it("includes Ukraine as unavailable", () => {
    const market = getDeliveryMarket("en");

    expect(market.all.find((c) => c.code === "UA"))
      .toMatchObject({ available: false });
  });

  it("excludes Russia and Belarus", () => {
    const codes = getDeliveryMarket("en")
      .all.map((c) => c.code);

    expect(codes).not.toContain("RU");
    expect(codes).not.toContain("BY");
  });

  it("supports future store-specific coverage", () => {
    const market = getDeliveryMarket(
      "en",
      ["CH", "IT", "UA"],
    );

    expect(market.available.map((c) => c.code))
      .toEqual(["CH", "IT", "UA"]);

    expect(market.unavailable).toHaveLength(53);
  });

  it("supports stores without enabled destinations", () => {
    const market = getDeliveryMarket("en", []);

    expect(market.available).toHaveLength(0);
    expect(market.unavailable).toHaveLength(56);
  });

  it("does not duplicate configured destinations", () => {
    const market = getDeliveryMarket(
      "en",
      ["CH", "CH", "LI"],
    );

    expect(market.available).toHaveLength(2);
  });
});


describe("Checkout delivery validation", () => {
  const valid = {
    email: "customer@example.com",
    name: "Test Customer",
    street: "Via Test 10",
    zip: "6900",
    city: "Lugano",
  };

  it("uses the same delivery country configuration", () => {
    expect(COUNTRIES).toBe(DEFAULT_DELIVERY_COUNTRIES);
  });

  it.each(EUROPE_COUNTRIES)(
    "matches delivery availability for %s",
    (country) => {
      const result = checkoutSchema.safeParse({
        ...valid,
        country,
      });

      expect(result.success).toBe(
        isDeliveryCountryAvailable(country),
      );

      if (!result.success) {
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              path: ["country"],
              message: "country",
            }),
          ]),
        );
      }
    },
  );

  it.each([
    "RU", "BY", "US", "ZZ", "", "ch", " CH ",
  ])("rejects unsupported country %s", (country) => {
    expect(checkoutSchema.safeParse({
      ...valid,
      country,
    }).success).toBe(false);
  });

  it("rejects a missing country", () => {
    expect(checkoutSchema.safeParse(valid).success)
      .toBe(false);
  });
});
