import { describe, expect, it } from "vitest";
import {
  accountProfileSchema,
  checkoutFormSchema,
} from "./validation";
import { EUROPE_COUNTRIES } from "./country-registry";

const valid = {
  firstName: "Mario",
  lastName: "Rossi",
  salutation: "",
  email: "mario@example.com",
  phone: "",
  street: "Via Roma 10",
  addressDetails: "",
  city: "Lugano",
  country: "CH",
  zip: "6900",
};

describe("Account profile validation", () => {
  it.each(EUROPE_COUNTRIES)(
    "accepts supported Account country %s",
    (country) => {
      expect(
        accountProfileSchema.safeParse({
          ...valid,
          country,
        }).success,
      ).toBe(true);
    },
  );

  it.each([
    ["CH", "6900"],
    ["LI", "9490"],
    ["IT", "22100"],
    ["DE", "10115"],
    ["FR", "75001"],
    ["UA", "01001"],
    ["GB", "SW1A 1AA"],
    ["NL", "1012 AB"],
    ["PL", "00-001"],
    ["PT", "1000-001"],
    ["IE", "D02 X285"],
  ])("accepts %s postcode %s", (country, zip) => {
    expect(
      accountProfileSchema.safeParse({
        ...valid,
        country,
        zip,
      }).success,
    ).toBe(true);
  });

  it.each(["", "123", "12345", "ABCD"])(
    "rejects invalid Swiss postcode %s",
    (zip) => {
      expect(
        accountProfileSchema.safeParse({
          ...valid,
          zip,
        }).success,
      ).toBe(false);
    },
  );

  it.each([
    "12\n34",
    "12\t34",
    "12\u000034",
    "<script>",
    "12345678901234567",
  ])("rejects malformed postcode %s", (zip) => {
    expect(
      accountProfileSchema.safeParse({
        ...valid,
        country: "IT",
        zip,
      }).success,
    ).toBe(false);
  });

  it("rejects unsupported countries", () => {
    expect(
      accountProfileSchema.safeParse({
        ...valid,
        country: "ZZ",
      }).success,
    ).toBe(false);
  });

  it("retains shared email validation", () => {
    expect(
      accountProfileSchema.safeParse({
        ...valid,
        email: "invalid",
      }).success,
    ).toBe(false);
  });

  it("retains shared name validation", () => {
    expect(
      accountProfileSchema.safeParse({
        ...valid,
        lastName: "",
      }).success,
    ).toBe(false);
  });

  it("does not expand Checkout delivery coverage", () => {
    expect(
      checkoutFormSchema.safeParse({
        ...valid,
        country: "IT",
        zip: "22100",
      }).success,
    ).toBe(false);
  });

  it("preserves Swiss Checkout validation", () => {
    expect(
      checkoutFormSchema.safeParse(valid).success,
    ).toBe(true);
  });
});
