import { describe, expect, it } from "vitest";
import {
  checkoutFormSchema,
  checkoutSchema,
  parseCheckoutContact,
} from "./validation";

const contact = {
  salutation: "",
  addressDetails: "",
  email: "test@example.com",
  phone: "",
  street: "Via Test 10",
  zip: "6900",
  city: "Lugano",
  country: "CH",
};

const split = {
  ...contact,
  firstName: "Mario",
  lastName: "De Luca",
};

describe("checkout contact compatibility", () => {
  it("accepts the new browser form", () => {
    expect(checkoutFormSchema.safeParse(split).success)
      .toBe(true);
  });

  it("requires first name", () => {
    expect(checkoutFormSchema.safeParse({
      ...split,
      firstName: "",
    }).success).toBe(false);
  });

  it("requires last name", () => {
    expect(checkoutFormSchema.safeParse({
      ...split,
      lastName: "",
    }).success).toBe(false);
  });

  it("enforces the combined name limit", () => {
    expect(checkoutFormSchema.safeParse({
      ...split,
      firstName: "A".repeat(60),
      lastName: "B".repeat(60),
    }).success).toBe(false);
  });

  it("retains the existing order representation", () => {
    const result = parseCheckoutContact(split);

    expect(result.success).toBe(true);

    if (!result.success) throw new Error("Invalid contact");

    expect(result.data).toEqual(checkoutSchema.parse({
      ...contact,
      name: "Mario De Luca",
    }));

    expect(result.data).not.toHaveProperty("firstName");
    expect(result.data).not.toHaveProperty("lastName");
  });

  it("retains legacy full-name compatibility", () => {
    expect(parseCheckoutContact({
      ...contact,
      name: "Mario De Luca",
    }).success).toBe(true);
  });

  it("rejects mixed name representations", () => {
    expect(parseCheckoutContact({
      ...split,
      name: "Another Name",
    }).success).toBe(false);
  });

  it("rejects an incomplete split name", () => {
    expect(parseCheckoutContact({
      ...contact,
      firstName: "Mario",
    }).success).toBe(false);
  });

  it("rejects numeric-only surnames", () => {
    expect(parseCheckoutContact({
      ...split,
      lastName: "123",
    }).success).toBe(false);
  });

  it("rejects control characters", () => {
    expect(parseCheckoutContact({
      ...split,
      firstName: "Ma" + String.fromCharCode(10) + "rio",
    }).success).toBe(false);
  });

  it("retains email validation", () => {
    expect(parseCheckoutContact({
      ...split,
      email: "invalid",
    }).success).toBe(false);
  });

  it("retains postcode validation", () => {
    expect(parseCheckoutContact({
      ...split,
      zip: "123",
    }).success).toBe(false);
  });
});
