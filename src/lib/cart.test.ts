import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createCartIdentity,
  verifyCartIdentity,
  checkoutCartCookieName,
} from "./checkout-cart-identity";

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

const secret = "a".repeat(64);

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("BETTER_AUTH_SECRET", secret);
  mocks.findMany.mockResolvedValue([]);
});

afterEach(() => vi.unstubAllEnvs());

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

    expect(mocks.set).toHaveBeenCalledTimes(2);

    const identity = mocks.set.mock.calls.find(
      ([name]) => name === checkoutCartCookieName(storeId),
    );

    expect(identity).toBeDefined();
    expect(
      verifyCartIdentity(identity?.[1], storeId, secret),
    ).not.toBeNull();

    expect(identity?.[2]).toEqual(expect.objectContaining({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 86400,
    }));

    expect(mocks.set).toHaveBeenCalledWith(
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


describe("cart identity lifecycle", () => {
  const entries = [{ v: "v1", q: 2 }];

  function existingCart(
    token: string | undefined,
    current = entries,
  ) {
    mocks.get.mockImplementation((name: string) => {
      if (name === "cart_store-1") {
        return { value: JSON.stringify(current) };
      }

      if (
        name === checkoutCartCookieName(storeId) &&
        token !== undefined
      ) {
        return { value: token };
      }

      return undefined;
    });
  }

  function writtenIdentity() {
    return mocks.set.mock.calls.find(
      ([name]) => name === checkoutCartCookieName(storeId),
    )?.[1];
  }

  it("preserves identity when cart contents are unchanged", async () => {
    const token = createCartIdentity(storeId, secret);
    existingCart(token);

    await writeCart(storeId, entries);

    expect(writtenIdentity()).toBeUndefined();
    expect(mocks.set).toHaveBeenCalledTimes(1);
  });

  it("rotates identity when quantity changes", async () => {
    const token = createCartIdentity(storeId, secret);
    existingCart(token);

    await writeCart(storeId, [{ v: "v1", q: 3 }]);

    const next = writtenIdentity();

    expect(next).toBeDefined();
    expect(next).not.toBe(token);
    expect(
      verifyCartIdentity(next, storeId, secret),
    ).not.toBeNull();
  });

  it("rotates identity when a variant changes", async () => {
    const token = createCartIdentity(storeId, secret);
    existingCart(token);

    await writeCart(storeId, [{ v: "v2", q: 2 }]);

    expect(writtenIdentity()).toBeDefined();
    expect(writtenIdentity()).not.toBe(token);
  });

  it("initializes identity for an existing legacy cart", async () => {
    existingCart(undefined);

    await writeCart(storeId, entries);

    expect(
      verifyCartIdentity(writtenIdentity(), storeId, secret),
    ).not.toBeNull();
  });

  it("replaces an invalid identity", async () => {
    existingCart("invalid");

    await writeCart(storeId, entries);

    expect(
      verifyCartIdentity(writtenIdentity(), storeId, secret),
    ).not.toBeNull();
  });

  it("replaces a foreign store identity", async () => {
    existingCart(createCartIdentity("store-2", secret));

    await writeCart(storeId, entries);

    expect(
      verifyCartIdentity(writtenIdentity(), storeId, secret),
    ).not.toBeNull();
  });

  it("does not create a new identity for an empty cart", async () => {
    existingCart(createCartIdentity(storeId, secret));

    await writeCart(storeId, []);

    expect(writtenIdentity()).toBeUndefined();
    expect(mocks.set).toHaveBeenCalledTimes(1);
  });

  it("rejects missing signing configuration before writing", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    existingCart(undefined);

    await expect(
      writeCart(storeId, entries),
    ).rejects.toThrow("CHECKOUT_IDENTITY_NOT_CONFIGURED");

    expect(mocks.set).not.toHaveBeenCalled();
  });
});


describe("Cart recovery identity renewal", () => {
  it("renews the identity even when cart entries are unchanged", async () => {
    const entries = [{ v: "v1", q: 2 }];
    const previousToken = createCartIdentity(storeId, secret);

    mocks.get.mockImplementation((name: string) => ({
      value: name === checkoutCartCookieName(storeId)
        ? previousToken
        : JSON.stringify(entries),
    }));

    await writeCart(storeId, entries, {
      renewCheckoutIdentity: true,
    });

    const call = mocks.set.mock.calls.find(
      args => args[0] === checkoutCartCookieName(storeId),
    );

    expect(call).toBeDefined();

    const nextToken = call?.[1] as string;

    expect(nextToken).not.toBe(previousToken);

    expect(
      verifyCartIdentity(nextToken, storeId, secret),
    ).not.toBeNull();

    expect(
      verifyCartIdentity(nextToken, storeId, secret),
    ).not.toBe(
      verifyCartIdentity(previousToken, storeId, secret),
    );
  });
});
