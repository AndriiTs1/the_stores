import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: mocks.get,
    set: mocks.set,
  }),
}));

vi.mock("./db", () => ({
  db: {
    productVariant: {
      findMany: mocks.findMany,
    },
  },
}));

import { getCartCount, readCart, writeCart } from "./cart";

const storeId = "store-1";

function setEntries(entries: unknown) {
  mocks.get.mockReturnValue({
    value: JSON.stringify(entries),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findMany.mockResolvedValue([]);
});

describe("cart count", () => {
  it("returns zero without querying an empty cart", async () => {
    expect(await getCartCount(storeId)).toBe(0);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it("counts quantities rather than distinct variants", async () => {
    setEntries([
      { v: "v1", q: 2 },
      { v: "v2", q: 3 },
    ]);
    mocks.findMany.mockResolvedValue([
      { id: "v1" },
      { id: "v2" },
    ]);

    expect(await getCartCount(storeId)).toBe(5);
  });

  it("excludes unavailable product records", async () => {
    setEntries([
      { v: "v1", q: 2 },
      { v: "missing", q: 4 },
    ]);
    mocks.findMany.mockResolvedValue([{ id: "v1" }]);

    expect(await getCartCount(storeId)).toBe(2);
  });

  it("restricts the query to active products of the current store", async () => {
    setEntries([{ v: "v1", q: 1 }]);

    await getCartCount(storeId);

    expect(mocks.findMany).toHaveBeenCalledExactlyOnceWith({
      where: {
        id: { in: ["v1"] },
        product: {
          storeId,
          status: "ACTIVE",
        },
      },
      select: { id: true },
    });
  });

  it("returns zero for malformed cookie data", async () => {
    mocks.get.mockReturnValue({ value: "invalid-json" });

    expect(await getCartCount(storeId)).toBe(0);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });
});

describe("cart storage", () => {
  it("reads valid entries", async () => {
    const entries = [{ v: "v1", q: 3 }];
    setEntries(entries);

    expect(await readCart(storeId)).toEqual(entries);
  });

  it("rejects invalid stored quantities", async () => {
    setEntries([{ v: "v1", q: 100 }]);

    expect(await readCart(storeId)).toEqual([]);
  });

  it("writes a valid cart to the store-specific cookie", async () => {
    const entries = [{ v: "v1", q: 2 }];

    await writeCart(storeId, entries);

    expect(mocks.set).toHaveBeenCalledExactlyOnceWith(
      "cart_store-1",
      JSON.stringify(entries),
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      }),
    );
  });

  it("rejects more than 50 lines without overwriting the cookie", async () => {
    const entries = Array.from({ length: 51 }, (_, i) => ({
      v: `v${i}`,
      q: 1,
    }));

    await expect(writeCart(storeId, entries)).rejects.toThrow();
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("rejects oversized cookies without overwriting existing data", async () => {
    await expect(
      writeCart(storeId, [{ v: "x".repeat(4000), q: 1 }]),
    ).rejects.toThrow();

    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("rejects invalid quantities before writing", async () => {
    await expect(
      writeCart(storeId, [{ v: "v1", q: 100 }]),
    ).rejects.toThrow();

    expect(mocks.set).not.toHaveBeenCalled();
  });
});
