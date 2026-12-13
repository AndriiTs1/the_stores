import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { Store } from "./tenant";
import type { CartLine } from "./cart";
import { EUROPE_COUNTRIES } from "./country-registry";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  reserveStock: vi.fn(),
  releaseStock: vi.fn(),
  computeCart: vi.fn(),
}));

vi.mock("./db", () => ({
  db: {
    $transaction: mocks.transaction,
  },
}));

vi.mock("./inventory", () => ({
  reserveStock: mocks.reserveStock,
  releaseStock: mocks.releaseStock,
}));

vi.mock("./money", () => ({
  computeCart: mocks.computeCart,
}));

import {
  createPendingOrder,
  DeliveryUnavailableError,
} from "./orders";

const input = (country: string) => ({
  store: {
    id: "test-store",
    currency: "CHF",
    shippingFlat: 900,
    freeShippingFrom: 10000,
    vatRateBp: 810,
  } as Store,
  locale: "en",
  email: "customer@example.com",
  address: {
    name: "Test Customer",
    street: "Via Test 10",
    zip: "6900",
    city: "Lugano",
    country,
  },
  lines: [{
    variantId: "variant-1",
    title: "Test product",
    sku: "TEST-001",
    options: {},
    unitPrice: 10000,
    quantity: 1,
    lineTotal: 10000,
  }] as CartLine[],
});

describe("Order service delivery protection", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.computeCart.mockReturnValue({
      subtotal: 0,
      shipping: 0,
      total: 0,
      vatAmount: 0,
      count: 0,
    });

    mocks.transaction.mockResolvedValue({
      id: "mock-order",
    });
  });

  const unavailable = EUROPE_COUNTRIES.filter(
    country => country !== "CH" && country !== "LI",
  );

  it.each([
    ...unavailable,
    "RU",
    "BY",
    "US",
    "ZZ",
    "",
    "ch",
    " CH ",
  ])("rejects %s before any order operation", async (country) => {
    await expect(
      createPendingOrder(input(country)),
    ).rejects.toBeInstanceOf(DeliveryUnavailableError);

    expect(mocks.computeCart).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.reserveStock).not.toHaveBeenCalled();
    expect(mocks.releaseStock).not.toHaveBeenCalled();
  });

  it.each(["CH", "LI"])(
    "allows %s to reach the existing transaction boundary",
    async (country) => {
      await expect(
        createPendingOrder(input(country)),
      ).resolves.toEqual({
        id: "mock-order",
      });

      expect(mocks.computeCart).toHaveBeenCalledOnce();
      expect(mocks.transaction).toHaveBeenCalledOnce();
    },
  );

  it("preserves the rejected destination in the typed error", async () => {
    await expect(
      createPendingOrder(input("IT")),
    ).rejects.toMatchObject({
      name: "DeliveryUnavailableError",
      country: "IT",
    });
  });
});
