import { describe, expect, it } from "vitest";
import { checkoutSchema, errorText } from "./validation";
import { CHECKOUT_FIELD_LIMITS } from "./checkout-limits";

const valid = {
  name: "Test Customer",
  street: "Via Test 10",
  zip: "6900",
  city: "Lugano",
  country: "CH",
};

function expectEmailError(email: unknown, message: string) {
  const result = checkoutSchema.safeParse({
    ...valid,
    email,
  });

  expect(result.success).toBe(false);

  if (!result.success) {
    expect(result.error.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: ["email"],
          message,
        }),
      ]),
    );
  }
}

describe("Checkout email validation", () => {
  it.each([
    "customer@example.com",
    "andrei.tsiurupa@example.ch",
    "customer+outlet@example.com",
    "first_last@example.it",
    "first-last@example.de",
    "customer123@example.fr",
    "customer@mail.example.com",
    "Customer@Example.COM",
    "a@example.ch",
    "customer@xn--bcher-kva.de",
  ])("accepts valid email %s", (email) => {
    expect(checkoutSchema.parse({
      ...valid,
      email,
    }).email).toBe(email);
  });

  it("trims surrounding whitespace", () => {
    expect(checkoutSchema.parse({
      ...valid,
      email: "  customer@example.com  ",
    }).email).toBe("customer@example.com");
  });

  it.each([
    "",
    " ",
    "   ",
    undefined,
    null,
    123,
  ])("rejects missing or invalid required email", (email) => {
    expectEmailError(email, "required");
  });

  it.each([
    "customer",
    "customer@",
    "@example.com",
    "customer@example",
    "customer@@example.com",
    "customer name@example.com",
    "customer@example..com",
    ".customer@example.com",
    "customer..name@example.com",
    "customer@example.com,other@example.com",
    "customer@example.com\nother@example.com",
    "customer\u0000@example.com",
  ])("rejects malformed email %s", (email) => {
    expectEmailError(email, "email");
  });

  const suffix =
    "@" + "b".repeat(63) + "." +
    "c".repeat(63) + ".com";

  const boundaryEmail = (length: number) =>
    "a".repeat(length - suffix.length) + suffix;

  it.each([-1, 0])(
    "accepts valid email at limit offset %s",
    (offset) => {
      const length = CHECKOUT_FIELD_LIMITS.email + offset;
      const email = boundaryEmail(length);

      expect(email).toHaveLength(length);

      expect(checkoutSchema.parse({
        ...valid,
        email,
      }).email).toBe(email);
    },
  );

  it("rejects email exceeding the shared limit", () => {
    const email = boundaryEmail(
      CHECKOUT_FIELD_LIMITS.email + 1,
    );

    expectEmailError(email, "tooLong");
  });

  it.each([
    ["de", "Bitte gib eine gültige E-Mail-Adresse ein."],
    ["fr", "Veuillez saisir une adresse e-mail valide."],
    ["it", "Inserisci un indirizzo e-mail valido."],
    ["en", "Please enter a valid email address."],
  ])("localizes email errors in %s", (locale, expected) => {
    expect(errorText("email", locale)).toBe(expected);
  });
});
