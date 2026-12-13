import { describe, expect, it } from "vitest";
import { checkoutSchema, errorText } from "./validation";
import { CHECKOUT_FIELD_LIMITS } from "./checkout-limits";

const valid = {
  name: "Test Customer",
  email: "customer@example.com",
  street: "Via Test 10",
  city: "Lugano",
  country: "CH",
};

function expectZipError(zip: unknown, message: string) {
  const result = checkoutSchema.safeParse({
    ...valid,
    zip,
  });

  expect(result.success).toBe(false);

  if (!result.success) {
    expect(result.error.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: ["zip"],
          message,
        }),
      ]),
    );
  }
}

describe("Checkout postcode validation", () => {
  it("preserves the shared four-digit limit", () => {
    expect(CHECKOUT_FIELD_LIMITS.zip).toBe(4);
  });

  it.each([
    "6900",
    "8001",
    "1201",
    "3000",
    "1000",
    "6500",
  ])("accepts Swiss postcode format %s", (zip) => {
    expect(checkoutSchema.parse({
      ...valid,
      zip,
    }).zip).toBe(zip);
  });

  it.each([
    "9490",
    "9494",
    "9495",
  ])("accepts Liechtenstein postcode format %s", (zip) => {
    expect(checkoutSchema.parse({
      ...valid,
      country: "LI",
      city: "Vaduz",
      zip,
    }).zip).toBe(zip);
  });

  it("trims surrounding whitespace", () => {
    expect(checkoutSchema.parse({
      ...valid,
      zip: "  6900  ",
    }).zip).toBe("6900");
  });

  it.each([
    "",
    " ",
    undefined,
    null,
    6900,
  ])("rejects missing or non-string postcode", (zip) => {
    expectZipError(zip, "required");
  });

  it.each([
    "6",
    "69",
    "690",
    "22100",
    "690000",
    "69 00",
    "69-00",
    "69A0",
    "ABCD",
    "+6900",
    "-6900",
    "69.0",
    "６９００",
    "٦٩٠٠",
    "69\n00",
    "69\u000000",
  ])("rejects invalid postcode %s", (zip) => {
    expectZipError(zip, "zip");
  });

  it.each([
    ["de", "Die PLZ hat genau 4 Ziffern."],
    ["fr", "Le NPA comporte exactement 4 chiffres."],
    ["it", "Il NPA ha esattamente 4 cifre."],
    ["en", "The postcode has exactly 4 digits."],
  ])("localizes postcode errors in %s", (locale, expected) => {
    expect(errorText("zip", locale)).toBe(expected);
  });
});
