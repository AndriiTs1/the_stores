import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  bindCheckoutDraft,
  checkoutDraftKey,
  clearCheckoutDraft,
  clearMatchingCheckoutDraft,
  readCheckoutDraft,
  writeCheckoutDraft,
} from "./checkout-draft";

const key = checkoutDraftKey("store-1");
const otherKey = checkoutDraftKey("store-2");

describe("Checkout draft completion", () => {
  let storage: Map<string, string>;

  beforeEach(() => {
    storage = new Map();

    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    });

    writeCheckoutDraft(key, { name: "Test Customer" });
    bindCheckoutDraft(key, "attempt-1");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("clears the matching purchase", () => {
    expect(clearMatchingCheckoutDraft(
      key, "attempt-1",
    )).toBe(true);

    expect(readCheckoutDraft(key)).toBeNull();
    expect(storage.has(`${key}:attempt`)).toBe(false);
  });

  it("preserves a different purchase", () => {
    expect(clearMatchingCheckoutDraft(
      key, "attempt-2",
    )).toBe(false);

    expect(readCheckoutDraft(key)).toEqual({
      name: "Test Customer",
    });
  });

  it("preserves a newly bound draft", () => {
    bindCheckoutDraft(key, "attempt-2");
    writeCheckoutDraft(key, { name: "New Customer" });

    expect(clearMatchingCheckoutDraft(
      key, "attempt-1",
    )).toBe(false);

    expect(readCheckoutDraft(key)).toEqual({
      name: "New Customer",
    });
  });

  it("does not clear another store", () => {
    writeCheckoutDraft(otherKey, { name: "Other Customer" });
    bindCheckoutDraft(otherKey, "attempt-1");

    clearMatchingCheckoutDraft(key, "attempt-1");

    expect(readCheckoutDraft(otherKey)).toEqual({
      name: "Other Customer",
    });
  });

  it("rejects an empty purchase identity", () => {
    expect(clearMatchingCheckoutDraft(key, "")).toBe(false);
    expect(readCheckoutDraft(key)).not.toBeNull();
  });

  it("preserves an unbound draft", () => {
    storage.delete(`${key}:attempt`);

    expect(clearMatchingCheckoutDraft(
      key, "attempt-1",
    )).toBe(false);

    expect(readCheckoutDraft(key)).not.toBeNull();
  });

  it("does not clear twice", () => {
    expect(clearMatchingCheckoutDraft(
      key, "attempt-1",
    )).toBe(true);

    expect(clearMatchingCheckoutDraft(
      key, "attempt-1",
    )).toBe(false);
  });

  it("preserves new data after completed cleanup", () => {
    clearMatchingCheckoutDraft(key, "attempt-1");

    writeCheckoutDraft(key, { name: "Next Customer" });
    bindCheckoutDraft(key, "attempt-2");

    expect(clearMatchingCheckoutDraft(
      key, "attempt-1",
    )).toBe(false);

    expect(readCheckoutDraft(key)).toEqual({
      name: "Next Customer",
    });
  });

  it("removes the identity during explicit draft cleanup", () => {
    clearCheckoutDraft(key);

    expect(readCheckoutDraft(key)).toBeNull();
    expect(storage.has(`${key}:attempt`)).toBe(false);
  });

  it("handles unavailable browser storage", () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new Error("Storage unavailable");
      },
      setItem: () => {
        throw new Error("Storage unavailable");
      },
      removeItem: () => {
        throw new Error("Storage unavailable");
      },
    });

    expect(() => bindCheckoutDraft(
      key, "attempt-1",
    )).not.toThrow();

    expect(clearMatchingCheckoutDraft(
      key, "attempt-1",
    )).toBe(false);
  });
});
