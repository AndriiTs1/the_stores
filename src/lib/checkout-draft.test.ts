import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  CHECKOUT_DEFAULTS,
  MAX_CHECKOUT_DRAFT_BYTES,
  checkoutDraftKey,
  readCheckoutDraft,
  writeCheckoutDraft,
  clearCheckoutDraft,
} from "./checkout-draft";

const key = checkoutDraftKey("test-store-a");
const otherKey = checkoutDraftKey("test-store-b");

describe("checkout draft storage", () => {
  let data: Map<string, string>;

  beforeEach(() => {
    data = new Map();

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

  it("returns null for a missing draft", () => {
    expect(readCheckoutDraft(key)).toBeNull();
  });

  it("preserves all nine supported fields", () => {
    const draft = {
      ...CHECKOUT_DEFAULTS,
      salutation: "ms",
      name: "Test Customer",
      email: "customer@example.com",
      phone: "+41791234567",
      street: "Via Test 10",
      zip: "6900",
      city: "Lugano",
      addressDetails: "Apartment 4",
      country: "LI",
    };

    writeCheckoutDraft(key, draft);

    expect(readCheckoutDraft(key)).toEqual(draft);
  });

  it("preserves incomplete form values", () => {
    const draft = {
      name: "A",
      email: "customer@",
      phone: "+4179",
      zip: "69",
      city: "",
    };

    writeCheckoutDraft(key, draft);

    expect(readCheckoutDraft(key)).toEqual(draft);
  });

  it("isolates drafts by store key", () => {
    writeCheckoutDraft(key, { name: "Customer A" });
    writeCheckoutDraft(otherKey, { name: "Customer B" });

    expect(readCheckoutDraft(key)).toEqual({
      name: "Customer A",
    });

    expect(readCheckoutDraft(otherKey)).toEqual({
      name: "Customer B",
    });

    clearCheckoutDraft(key);

    expect(readCheckoutDraft(key)).toBeNull();

    expect(readCheckoutDraft(otherKey)).toEqual({
      name: "Customer B",
    });
  });

  it("filters unknown fields when writing", () => {
    writeCheckoutDraft(key, {
      name: "Customer",
      unknown: "not allowed",
      paymentCard: "test-value",
    });

    expect(JSON.parse(data.get(key)!)).toEqual({
      name: "Customer",
    });
  });

  it("filters unknown fields when reading", () => {
    data.set(key, JSON.stringify({
      name: "Customer",
      unexpected: true,
    }));

    expect(readCheckoutDraft(key)).toEqual({
      name: "Customer",
    });

    expect(JSON.parse(data.get(key)!)).toEqual({
      name: "Customer",
    });
  });

  it("rejects prototype-related unknown fields", () => {
    data.set(
      key,
      '{"name":"Customer","__proto__":{"polluted":true},"constructor":"invalid"}',
    );

    expect(readCheckoutDraft(key)).toEqual({
      name: "Customer",
    });
  });

  it("filters non-string values", () => {
    writeCheckoutDraft(key, {
      name: "Customer",
      email: 123,
      phone: null,
      street: {},
      city: [],
      zip: false,
    });

    expect(readCheckoutDraft(key)).toEqual({
      name: "Customer",
    });
  });

  it.each([
    "{broken",
    "",
    "null",
    "[]",
    "123",
    "true",
    '"text"',
  ])("removes malformed draft: %s", (raw) => {
    data.set(key, raw);

    expect(readCheckoutDraft(key)).toBeNull();
    expect(data.has(key)).toBe(false);
  });

  it.each([
    ["name", 120],
    ["email", 200],
    ["phone", 40],
    ["street", 200],
    ["zip", 4],
    ["city", 100],
    ["addressDetails", 120],
  ] as const)(
    "enforces length limits for %s",
    (field, limit) => {
      const valid = "a".repeat(limit);
      const invalid = "a".repeat(limit + 1);

      writeCheckoutDraft(key, { [field]: valid });

      expect(readCheckoutDraft(key)).toEqual({
        [field]: valid,
      });

      writeCheckoutDraft(key, { [field]: invalid });

      expect(readCheckoutDraft(key)).toEqual({});

      data.set(key, JSON.stringify({
        [field]: invalid,
      }));

      expect(readCheckoutDraft(key)).toEqual({});
    },
  );

  it.each(["CH", "LI"])(
    "preserves supported delivery country %s",
    (country) => {
      writeCheckoutDraft(key, { country });

      expect(readCheckoutDraft(key)).toEqual({
        country,
      });
    },
  );

  it.each(["IT", "UA", "RU", "BY", "US", "ZZ", "ch", ""])(
    "filters unsupported delivery country %s",
    (country) => {
      writeCheckoutDraft(key, { country });

      expect(readCheckoutDraft(key)).toEqual({});
    },
  );

  it.each(["", "mr", "ms"])(
    "preserves supported salutation %s",
    (salutation) => {
      writeCheckoutDraft(key, { salutation });

      expect(readCheckoutDraft(key)).toEqual({
        salutation,
      });
    },
  );

  it("filters unsupported salutation", () => {
    writeCheckoutDraft(key, { salutation: "invalid" });

    expect(readCheckoutDraft(key)).toEqual({});
  });

  it("removes oversized ASCII drafts", () => {
    data.set(key, JSON.stringify({
      name: "a".repeat(MAX_CHECKOUT_DRAFT_BYTES),
    }));

    expect(readCheckoutDraft(key)).toBeNull();
    expect(data.has(key)).toBe(false);
  });

  it("enforces the UTF-8 byte limit", () => {
    const raw = JSON.stringify({
      name: "Ж".repeat(5000),
    });

    expect(raw.length).toBeLessThan(
      MAX_CHECKOUT_DRAFT_BYTES,
    );

    expect(
      new TextEncoder().encode(raw).byteLength,
    ).toBeGreaterThan(MAX_CHECKOUT_DRAFT_BYTES);

    data.set(key, raw);

    expect(readCheckoutDraft(key)).toBeNull();
    expect(data.has(key)).toBe(false);
  });

  it("preserves multilingual customer data", () => {
    const draft = {
      name: "Олена Коваль",
      city: "Zürich",
      street: "Rue de Genève 10",
      addressDetails: "Entrée côté jardin",
    };

    writeCheckoutDraft(key, draft);

    expect(readCheckoutDraft(key)).toEqual(draft);
  });

  it("clears an existing draft", () => {
    writeCheckoutDraft(key, { name: "Customer" });

    clearCheckoutDraft(key);

    expect(data.has(key)).toBe(false);
    expect(readCheckoutDraft(key)).toBeNull();
  });

  it("clears the previous draft on invalid input", () => {
    writeCheckoutDraft(key, { name: "Customer" });

    writeCheckoutDraft(key, null);

    expect(data.has(key)).toBe(false);
  });

  it("handles unavailable browser storage", () => {
    vi.stubGlobal("sessionStorage", undefined);

    expect(readCheckoutDraft(key)).toBeNull();

    expect(() => {
      writeCheckoutDraft(key, { name: "Customer" });
    }).not.toThrow();

    expect(() => {
      clearCheckoutDraft(key);
    }).not.toThrow();
  });

  it("handles blocked storage operations", () => {
    const blocked = () => {
      throw new Error("Storage blocked");
    };

    vi.stubGlobal("sessionStorage", {
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    });

    expect(readCheckoutDraft(key)).toBeNull();

    expect(() => {
      writeCheckoutDraft(key, { name: "Customer" });
    }).not.toThrow();

    expect(() => {
      clearCheckoutDraft(key);
    }).not.toThrow();
  });

  it("handles storage quota failures", () => {
    writeCheckoutDraft(key, { name: "Old Customer" });

    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: () => {
        throw new Error("Quota exceeded");
      },
      removeItem: (key: string) => {
        data.delete(key);
      },
    });

    expect(() => {
      writeCheckoutDraft(key, { name: "New Customer" });
    }).not.toThrow();

    expect(data.has(key)).toBe(false);
  });
});
