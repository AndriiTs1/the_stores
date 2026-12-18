import { describe, expect, it } from "vitest";
import { readPlatformWishlist } from "./platform-wishlist";
import { MAX_ITEMS } from "./wishlist";

function storage(entries: Record<string, string>): Storage {
  const data = new Map(Object.entries(entries));

  return {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
  };
}

describe("platform wishlist", () => {
  it("combines stores without mixing their products", () => {
    expect(readPlatformWishlist(storage({
      "merkliste:demo": '["a","b"]',
      "merkliste:avenue": '["x"]',
    }))).toEqual([
      { storeSlug: "avenue", ids: ["x"] },
      { storeSlug: "demo", ids: ["a", "b"] },
    ]);
  });

  it("preserves identical ids in different stores", () => {
    expect(readPlatformWishlist(storage({
      "merkliste:demo": '["a"]',
      "merkliste:avenue": '["a"]',
    }))).toHaveLength(2);
  });

  it("ignores unrelated storage keys", () => {
    expect(readPlatformWishlist(storage({
      "cart": '["a"]',
      "preferences": '["b"]',
    }))).toEqual([]);
  });

  it("rejects invalid store slugs", () => {
    expect(readPlatformWishlist(storage({
      "merkliste:": '["a"]',
      "merkliste:../admin": '["b"]',
      "merkliste:shop.example.ch": '["c"]',
    }))).toEqual([]);
  });

  it("ignores corrupted and empty lists", () => {
    expect(readPlatformWishlist(storage({
      "merkliste:demo": "{broken",
      "merkliste:avenue": "[]",
    }))).toEqual([]);
  });

  it("removes duplicate and invalid ids", () => {
    expect(readPlatformWishlist(storage({
      "merkliste:demo": '["a","a",42,"","b"]',
    }))).toEqual([
      { storeSlug: "demo", ids: ["a", "b"] },
    ]);
  });

  it("preserves the existing per-store limit", () => {
    const ids = Array.from(
      { length: MAX_ITEMS + 10 },
      (_, i) => `p${i}`,
    );

    expect(readPlatformWishlist(storage({
      "merkliste:demo": JSON.stringify(ids),
    }))[0].ids).toHaveLength(MAX_ITEMS);
  });

  it("handles blocked storage", () => {
    const blocked = storage({});
    Object.defineProperty(blocked, "length", {
      get() { throw new Error("Denied"); },
    });

    expect(readPlatformWishlist(blocked)).toEqual([]);
  });

  it("does not modify existing storage", () => {
    const raw = '["a","b","a"]';
    const data = storage({ "merkliste:demo": raw });

    readPlatformWishlist(data);

    expect(data.getItem("merkliste:demo")).toBe(raw);
    expect(data.length).toBe(1);
  });
});
