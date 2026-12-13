import { describe, expect, it } from "vitest";
import { checkoutSchema } from "./validation";
import { CHECKOUT_DEFAULTS } from "./checkout-draft";

const valid = {
  email: "customer@example.com",
  name: "Test Customer",
  street: "Via Test 10",
  zip: "6900",
  city: "Lugano",
  country: "CH",
};

describe("Checkout optional customer fields", () => {
  it("accepts the existing checkout contract", () => {
    expect(checkoutSchema.safeParse(valid).success)
      .toBe(true);
  });

  it("accepts empty optional fields", () => {
    expect(checkoutSchema.safeParse({
      ...valid,
      salutation: "",
      addressDetails: "",
    }).success).toBe(true);
  });

  it.each(["mr", "ms"])(
    "accepts salutation %s",
    (salutation) => {
      expect(checkoutSchema.safeParse({
        ...valid,
        salutation,
      }).success).toBe(true);
    },
  );

  it("rejects unknown salutation values", () => {
    expect(checkoutSchema.safeParse({
      ...valid,
      salutation: "unknown",
    }).success).toBe(false);
  });

  it("preserves additional address information", () => {
    const result = checkoutSchema.parse({
      ...valid,
      addressDetails: "Apartment 4, floor 2",
    });

    expect(result.addressDetails)
      .toBe("Apartment 4, floor 2");
  });

  it("trims additional address information", () => {
    const result = checkoutSchema.parse({
      ...valid,
      addressDetails: "  Apartment 4  ",
    });

    expect(result.addressDetails)
      .toBe("Apartment 4");
  });

  it("accepts the maximum address details length", () => {
    expect(checkoutSchema.safeParse({
      ...valid,
      addressDetails: "a".repeat(120),
    }).success).toBe(true);
  });

  it("rejects excessive address details", () => {
    expect(checkoutSchema.safeParse({
      ...valid,
      addressDetails: "a".repeat(121),
    }).success).toBe(false);
  });

  it("rejects non-string address details", () => {
    expect(checkoutSchema.safeParse({
      ...valid,
      addressDetails: 123,
    }).success).toBe(false);
  });

  it("preserves existing delivery restrictions", () => {
    expect(checkoutSchema.safeParse({
      ...valid,
      country: "IT",
    }).success).toBe(false);
  });

  it("keeps Liechtenstein available", () => {
    expect(checkoutSchema.safeParse({
      ...valid,
      country: "LI",
    }).success).toBe(true);
  });

  it("does not preselect a salutation", () => {
    expect(CHECKOUT_DEFAULTS.salutation).toBe("");
  });

  it("initializes address details as empty", () => {
    expect(CHECKOUT_DEFAULTS.addressDetails).toBe("");
  });
});
