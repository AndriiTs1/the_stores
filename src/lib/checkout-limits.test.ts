import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { CHECKOUT_FIELD_LIMITS } from "./checkout-limits";
import {
  CHECKOUT_DEFAULTS,
  checkoutDraftKey,
  readCheckoutDraft,
  writeCheckoutDraft,
} from "./checkout-draft";
import { checkoutSchema } from "./validation";

const key = checkoutDraftKey("limits-test");

const validCheckout = {
  ...CHECKOUT_DEFAULTS,
  name: "Test Customer",
  email: "customer@example.com",
  phone: "+41791234567",
  street: "Via Test 10",
  zip: "6900",
  city: "Lugano",
  country: "CH",
};

describe("shared checkout limits contract", () => {
  beforeEach(() => {
    const data = new Map<string, string>();

    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
      removeItem: (key: string) => {
        data.delete(key);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("covers exactly all nine checkout fields", () => {
    expect(
      Object.keys(CHECKOUT_FIELD_LIMITS).sort(),
    ).toEqual(
      Object.keys(CHECKOUT_DEFAULTS).sort(),
    );

    expect(
      Object.keys(CHECKOUT_FIELD_LIMITS),
    ).toHaveLength(9);
  });

  it("accepts a complete valid checkout", () => {
    expect(
      checkoutSchema.safeParse(validCheckout).success,
    ).toBe(true);
  });

  it.each([
    "name",
    "street",
    "city",
    "addressDetails",
  ] as const)(
    "accepts the exact length boundary for %s",
    (field) => {
      const value = "a".repeat(
        CHECKOUT_FIELD_LIMITS[field],
      );

      writeCheckoutDraft(key, { [field]: value });

      expect(readCheckoutDraft(key)).toEqual({
        [field]: value,
      });

      expect(
        checkoutSchema.safeParse({
          ...validCheckout,
          [field]: value,
        }).success,
      ).toBe(true);
    },
  );

  it.each([
    "name",
    "street",
    "city",
    "addressDetails",
    "email",
    "phone",
  ] as const)(
    "rejects values exceeding the limit for %s",
    (field) => {
      const value = "a".repeat(
        CHECKOUT_FIELD_LIMITS[field] + 1,
      );

      writeCheckoutDraft(key, { [field]: value });

      expect(readCheckoutDraft(key)).toEqual({});

      const result = checkoutSchema.safeParse({
        ...validCheckout,
        [field]: value,
      });

      expect(result.success).toBe(false);

      if (!result.success) {
        expect(result.error.issues).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              path: [field],
              message: "tooLong",
            }),
          ]),
        );
      }
    },
  );

  it("preserves a four-digit postcode", () => {
    expect(CHECKOUT_FIELD_LIMITS.zip).toBe(4);

    writeCheckoutDraft(key, { zip: "6900" });

    expect(readCheckoutDraft(key)).toEqual({
      zip: "6900",
    });

    expect(
      checkoutSchema.safeParse(validCheckout).success,
    ).toBe(true);
  });

  it("rejects an oversized postcode", () => {
    writeCheckoutDraft(key, { zip: "69000" });

    expect(readCheckoutDraft(key)).toEqual({});

    expect(
      checkoutSchema.safeParse({
        ...validCheckout,
        zip: "69000",
      }).success,
    ).toBe(false);
  });

  it("preserves incomplete drafts without accepting orders", () => {
    const incomplete = {
      name: "A",
      email: "customer@",
      zip: "69",
    };

    writeCheckoutDraft(key, incomplete);

    expect(readCheckoutDraft(key)).toEqual(
      incomplete,
    );

    expect(
      checkoutSchema.safeParse({
        ...CHECKOUT_DEFAULTS,
        ...incomplete,
      }).success,
    ).toBe(false);
  });
});
