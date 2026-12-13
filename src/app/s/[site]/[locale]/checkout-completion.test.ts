import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  delete: vi.fn(),
  findFirst: vi.fn(),
  clearCart: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: mocks.get,
    delete: mocks.delete,
  }),
  headers: async () => new Headers(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    order: {
      findFirst: mocks.findFirst,
    },
  },
}));

vi.mock("@/lib/tenant", () => ({
  getStoreAndLocale: async () => ({
    store: { id: "s1", slug: "demo" },
    locale: "en",
  }),
  getBase: async () => "/s/demo",
}));

vi.mock("@/lib/cart", () => ({
  clearCart: mocks.clearCart,
  getCartLines: vi.fn(),
  readCart: vi.fn(),
  writeCart: vi.fn(),
}));

import { completeCheckout } from "./actions";

import {
  checkoutCartCookieName,
  createCartIdentity,
  verifyCartIdentity,
} from "@/lib/checkout-cart-identity";

import {
  createOrderAccessToken,
  orderAccessCookieName,
} from "@/lib/order-access";

const secret = "a".repeat(64);
const storeId = "s1";
const orderId = "o1";

describe("Authorized checkout completion", () => {
  let token: string;
  let access: string;
  let checkoutKey: string;

  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("BETTER_AUTH_SECRET", secret);

    token = createCartIdentity(storeId, secret);
    checkoutKey = verifyCartIdentity(
      token, storeId, secret,
    )!;

    access = createOrderAccessToken(
      storeId, orderId, secret,
    );

    mocks.get.mockImplementation((name: string) => {
      if (name === checkoutCartCookieName(storeId)) {
        return { value: token };
      }

      if (name === orderAccessCookieName(storeId, orderId)) {
        return { value: access };
      }

      return undefined;
    });

    mocks.findFirst.mockResolvedValue({
      storeId,
      status: "PAID",
      checkoutKey,
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  function complete(id = orderId) {
    return completeCheckout("demo", "en", id);
  }

  function expectPreserved() {
    expect(mocks.clearCart).not.toHaveBeenCalled();
    expect(mocks.delete).not.toHaveBeenCalled();
  }

  it("clears the authorized paid purchase", async () => {
    expect(await complete()).toBe(true);

    expect(mocks.clearCart)
      .toHaveBeenCalledExactlyOnceWith(storeId);

    expect(mocks.delete)
      .toHaveBeenCalledExactlyOnceWith(
        checkoutCartCookieName(storeId),
      );

    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { id: orderId, storeId },
      select: {
        storeId: true,
        status: true,
        checkoutKey: true,
      },
    });
  });

  it("completes a fulfilled purchase", async () => {
    mocks.findFirst.mockResolvedValue({
      storeId,
      status: "FULFILLED",
      checkoutKey,
    });

    expect(await complete()).toBe(true);
    expect(mocks.clearCart).toHaveBeenCalledOnce();
  });

  it.each([
    "PENDING", "CANCELLED", "REFUNDED",
  ])("preserves the cart for %s", async status => {
    mocks.findFirst.mockResolvedValue({
      storeId, status, checkoutKey,
    });

    expect(await complete()).toBe(false);
    expectPreserved();
  });

  it("rejects missing order access", async () => {
    access = "";

    expect(await complete()).toBe(false);
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expectPreserved();
  });

  it("rejects access to another order", async () => {
    access = createOrderAccessToken(
      storeId, "another-order", secret,
    );

    expect(await complete()).toBe(false);
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expectPreserved();
  });

  it("rejects access from another store", async () => {
    access = createOrderAccessToken(
      "s2", orderId, secret,
    );

    expect(await complete()).toBe(false);
    expectPreserved();
  });

  it("preserves a newly created cart", async () => {
    token = createCartIdentity(storeId, secret);

    expect(await complete()).toBe(false);
    expectPreserved();
  });

  it("rejects a foreign cart identity", async () => {
    token = createCartIdentity("s2", secret);

    expect(await complete()).toBe(false);
    expectPreserved();
  });

  it.each(["", "invalid-token"])(
    "rejects invalid cart identity %s",
    async value => {
      token = value;

      expect(await complete()).toBe(false);
      expectPreserved();
    },
  );

  it("preserves the cart when the order is missing", async () => {
    mocks.findFirst.mockResolvedValue(null);

    expect(await complete()).toBe(false);
    expectPreserved();
  });

  it("preserves the cart for a legacy order", async () => {
    mocks.findFirst.mockResolvedValue({
      storeId,
      status: "PAID",
      checkoutKey: null,
    });

    expect(await complete()).toBe(false);
    expectPreserved();
  });

  it("rejects an inconsistent store result", async () => {
    mocks.findFirst.mockResolvedValue({
      storeId: "s2",
      status: "PAID",
      checkoutKey,
    });

    expect(await complete()).toBe(false);
    expectPreserved();
  });

  it.each(["", "x".repeat(129)])(
    "rejects invalid order identifiers",
    async id => {
      expect(await complete(id)).toBe(false);
      expect(mocks.findFirst).not.toHaveBeenCalled();
      expectPreserved();
    },
  );

  it("does not clear again after identity retirement", async () => {
    mocks.delete.mockImplementation(() => {
      token = "";
    });

    expect(await complete()).toBe(true);
    expect(await complete()).toBe(false);

    expect(mocks.clearCart).toHaveBeenCalledOnce();
    expect(mocks.delete).toHaveBeenCalledOnce();
  });

  it("preserves the cart after a database failure", async () => {
    mocks.findFirst.mockRejectedValue(
      new Error("Database unavailable"),
    );

    await expect(complete()).rejects.toThrow(
      "Database unavailable",
    );

    expectPreserved();
  });
});
