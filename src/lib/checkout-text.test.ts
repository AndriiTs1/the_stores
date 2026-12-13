import { describe, expect, it } from "vitest";
import { checkoutSchema } from "./validation";

const valid = {
  salutation: "",
  email: "customer@example.com",
  phone: "+41791234567",
  name: "Test Customer",
  street: "Via Test 10",
  zip: "6900",
  city: "Lugano",
  country: "CH",
  addressDetails: "",
};

describe("international checkout text", () => {
  it.each([
    "Jean-Pierre Dubois",
    "Maria D’Angelo",
    "Jörg Müller",
    "François Dupont",
    "Олена Коваль",
    "Andrii Tsiurupa",
    "Łukasz Kowalski",
    "李明",
    "محمد علي",
    "Nguyễn Văn An",
    "Anne Marie Smith",
    "Patrick O'Connor",
  ])("accepts international name %s", (name) => {
    expect(
      checkoutSchema.safeParse({
        ...valid,
        name,
      }).success,
    ).toBe(true);
  });

  it.each([
    "Lugano",
    "Zürich",
    "Genève",
    "St. Gallen",
    "La Chaux-de-Fonds",
    "Biel/Bienne",
    "Schaan",
    "Vaduz",
    "Yverdon-les-Bains",
  ])("accepts city %s", (city) => {
    expect(
      checkoutSchema.safeParse({
        ...valid,
        city,
      }).success,
    ).toBe(true);
  });

  it.each([
    "Via San Gottardo 12/A",
    "Rue de Genève 10",
    "Bahnhofstrasse 25",
    "St. Gallerstrasse 8",
    "Chemin de l'Église 4",
    "Via Roma 10–12",
    "Landstrasse 7",
    "P.O. Box 123",
  ])("accepts address %s", (street) => {
    expect(
      checkoutSchema.safeParse({
        ...valid,
        street,
      }).success,
    ).toBe(true);
  });

  it.each([
    "Apartment 4",
    "Floor 2",
    "c/o Müller",
    "12/A",
    "4",
    "Entrée côté jardin",
    "",
  ])("accepts additional address %s", (addressDetails) => {
    expect(
      checkoutSchema.safeParse({
        ...valid,
        addressDetails,
      }).success,
    ).toBe(true);
  });

  it.each([
    "123456",
    "!!!",
    "---",
    "...",
    "😀😀",
  ])("rejects invalid name %s", (name) => {
    expect(
      checkoutSchema.safeParse({
        ...valid,
        name,
      }).success,
    ).toBe(false);
  });

  it.each([
    "123456",
    "!!!",
    "---",
    "...",
    "😀😀",
  ])("rejects invalid city %s", (city) => {
    expect(
      checkoutSchema.safeParse({
        ...valid,
        city,
      }).success,
    ).toBe(false);
  });

  it.each([
    "!!!",
    "---",
    "...",
    "😀😀",
  ])("rejects invalid address %s", (street) => {
    expect(
      checkoutSchema.safeParse({
        ...valid,
        street,
      }).success,
    ).toBe(false);
  });

  it.each([
    "name",
    "city",
    "street",
    "addressDetails",
  ] as const)(
    "rejects embedded control characters in %s",
    (field) => {
      for (const control of [
        "\u0000",
        "\u0007",
        "\u001b",
        "\u007f",
        "\n",
        "\r",
      ]) {
        expect(
          checkoutSchema.safeParse({
            ...valid,
            [field]: `Valid${control}Text`,
          }).success,
        ).toBe(false);
      }
    },
  );

  it("trims surrounding whitespace", () => {
    const result = checkoutSchema.parse({
      ...valid,
      name: "  Jean-Pierre Dubois  ",
      city: "  Lugano  ",
      street: "  Via Roma 10  ",
    });

    expect(result.name).toBe("Jean-Pierre Dubois");
    expect(result.city).toBe("Lugano");
    expect(result.street).toBe("Via Roma 10");
  });
});
