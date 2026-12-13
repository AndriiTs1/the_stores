import { describe, expect, it } from "vitest";
import { checkoutSchema, errorText } from "./validation";
import { normalizeCheckoutPhone } from "./phone-market";

const valid = {
  email: "customer@example.com",
  name: "Test Customer",
  street: "Via Test 10",
  zip: "6900",
  city: "Lugano",
  country: "CH",
};

describe("Checkout phone validation", () => {
  it("allows an omitted phone", () => {
    expect(checkoutSchema.parse(valid).phone)
      .toBeUndefined();
  });

  it.each(["", "   "])(
    "allows an empty optional phone",
    (phone) => {
      expect(checkoutSchema.parse({
        ...valid,
        phone,
      }).phone).toBe("");
    },
  );

  it.each([
    ["079 123 45 67", "+41791234567"],
    ["+41 79 123 45 67", "+41791234567"],
    ["+39 312 345 6789", "+393123456789"],
    ["+380 67 123 4567", "+380671234567"],
    ["+7 701 123 4567", "+77011234567"],
  ])("normalizes %s", (phone, expected) => {
    expect(normalizeCheckoutPhone(phone))
      .toBe(expected);

    expect(checkoutSchema.parse({
      ...valid,
      phone,
    }).phone).toBe(expected);
  });

  it.each([
    "+++",
    "123",
    "+41",
    "+41123",
    "hello",
    "Call +41791234567",
    "+41791234567 ext 123",
    "+7 912 345 6789",
    "+375 29 123 4567",
    "+1 202 555 0123",
    "+61 412 345 678",
  ])("rejects unsupported or invalid phone %s", (phone) => {
    expect(normalizeCheckoutPhone(phone)).toBeNull();

    const result = checkoutSchema.safeParse({
      ...valid,
      phone,
    });

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            path: ["phone"],
            message: "phone",
          }),
        ]),
      );
    }
  });

  it("rejects excessively long input", () => {
    expect(checkoutSchema.safeParse({
      ...valid,
      phone: "1".repeat(41),
    }).success).toBe(false);
  });

  it.each(["CH", "LI"])(
    "allows a Ukrainian phone for delivery to %s",
    (country) => {
      expect(checkoutSchema.parse({
        ...valid,
        country,
        phone: "+380 67 123 4567",
      }).phone).toBe("+380671234567");
    },
  );

  it.each([
    ["de", "Bitte gib eine gültige Telefonnummer"],
    ["fr", "Veuillez saisir un numéro de téléphone valide"],
    ["it", "Inserisci un numero di telefono valido"],
    ["en", "Please enter a valid phone number"],
  ])("localizes phone errors in %s", (locale, expected) => {
    expect(errorText("phone", locale))
      .toContain(expected);
  });
});
