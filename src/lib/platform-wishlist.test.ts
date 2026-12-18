import { describe, expect, it } from "vitest";
import {
  parseWishlistItems,
  PLATFORM_WISHLIST_REQUEST_LIMIT,
  readPlatformWishlist,
  wishlistQuery,
} from "./platform-wishlist";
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

describe("shared wishlist lookup (api/wishlist query)", () => {
  it("round-trips every store's list in order", () => {
    const groups = [
      { storeSlug: "avenue", ids: ["a1", "a2"] },
      { storeSlug: "demo", ids: ["d1"] },
    ];
    const params = new URLSearchParams(wishlistQuery(groups, "fr"));
    expect(params.get("locale")).toBe("fr");
    expect(parseWishlistItems(params.getAll("items"))).toEqual(groups);
  });

  it("drops malformed items and invalid slugs; keeps ids with colons whole", () => {
    expect(parseWishlistItems([":x", "noid", "Bad Slug:1", "../x:1", "shop:id:with:colons", "shop:"])).toEqual([
      { storeSlug: "shop", ids: ["id:with:colons"] },
    ]);
  });

  it("never asks for more than the request limit", () => {
    const items = Array.from({ length: 250 }, (_, i) => `shop:p${i}`);
    expect(parseWishlistItems(items)[0].ids).toHaveLength(PLATFORM_WISHLIST_REQUEST_LIMIT);
  });
});
