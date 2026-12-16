import { describe, expect, it } from "vitest";
import {
  personalNameSchema,
  formatPersonalName,
} from "./validation";

describe("shared personal name contract", () => {
  it.each([
    ["Mario", "Rossi"],
    ["Andrii", "Test"],
    ["Jean-Pierre", "Dupont"],
    ["Anne", "O’Connor"],
    ["Maria", "De Luca"],
    ["Олена", "Коваль"],
    ["李", "王"],
    ["A", "B"],
    ["محمد", "علي"],
  ])("accepts international name %s %s", (firstName, lastName) => {
    expect(
      personalNameSchema.safeParse({ firstName, lastName }).success,
    ).toBe(true);
  });

  it.each([
    ["", "Rossi"],
    ["Mario", ""],
    ["   ", "Rossi"],
    ["Mario", "   "],
    ["123", "Rossi"],
    ["Mario", "123"],
    ["Ma" + String.fromCharCode(10) + "rio", "Rossi"],
    ["Mario", "Ros" + String.fromCharCode(9) + "si"],
    ["Ma" + String.fromCharCode(0) + "rio", "Rossi"],
    ["Mario", "Ros" + String.fromCharCode(0x2028) + "si"],
  ])("rejects invalid name parts", (firstName, lastName) => {
    expect(
      personalNameSchema.safeParse({ firstName, lastName }).success,
    ).toBe(false);
  });

  it.each([0, 9, 10, 13, 127, 0x2028, 0x2029])(
    "rejects boundary control character %i",
    (code) => {
      const character = String.fromCharCode(code);

      expect(
        personalNameSchema.safeParse({
          firstName: character + "Mario",
          lastName: "Rossi",
        }).success,
      ).toBe(false);

      expect(
        personalNameSchema.safeParse({
          firstName: "Mario",
          lastName: "Rossi" + character,
        }).success,
      ).toBe(false);
    },
  );

  it("normalizes surrounding whitespace", () => {
    expect(
      personalNameSchema.parse({
        firstName: "  Mario  ",
        lastName: "  De Luca  ",
      }),
    ).toEqual({
      firstName: "Mario",
      lastName: "De Luca",
    });
  });

  it("preserves the existing full-name format", () => {
    expect(
      formatPersonalName(" Mario ", " De Luca "),
    ).toBe("Mario De Luca");
  });

  it("accepts the exact combined length limit", () => {
    expect(
      personalNameSchema.safeParse({
        firstName: "A".repeat(59),
        lastName: "B".repeat(60),
      }).success,
    ).toBe(true);
  });

  it("rejects a combined name above the existing limit", () => {
    expect(
      personalNameSchema.safeParse({
        firstName: "A".repeat(60),
        lastName: "B".repeat(60),
      }).success,
    ).toBe(false);
  });

  it("rejects an oversized individual name", () => {
    expect(
      personalNameSchema.safeParse({
        firstName: "A".repeat(121),
        lastName: "B",
      }).success,
    ).toBe(false);
  });
});
