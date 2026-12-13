import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Store } from "./tenant";
import type { CartLine } from "./cart";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  computeCart: vi.fn(),
  reserveStock: vi.fn(),
  releaseStock: vi.fn(),
}));

vi.mock("./db", () => ({
  db: {
    $transaction: mocks.transaction,
  },
}));

vi.mock("./money", () => ({
  computeCart: mocks.computeCart,
}));

vi.mock("./inventory", () => ({
  reserveStock: mocks.reserveStock,
  releaseStock: mocks.releaseStock,
}));

import {
  createPendingOrder,
  EmptyCartError,
  OrderValidationError,
} from "./orders";

function input() {
  return {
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
      country: "CH",
      phone: "+41791234567",
      salutation: "ms" as const,
      addressDetails: "Apartment 12",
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
  };
}

describe("Order service contact validation", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.computeCart.mockReturnValue({
      subtotal: 10000,
      shipping: 0,
      total: 10000,
      vatAmount: 749,
      count: 1,
    });

    mocks.transaction.mockResolvedValue({
      id: "mock-order",
    });
  });

  function expectNoSideEffects() {
    expect(mocks.computeCart).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.reserveStock).not.toHaveBeenCalled();
    expect(mocks.releaseStock).not.toHaveBeenCalled();
  }

  it.each([
    "",
    "invalid-email",
    "a".repeat(201),
  ])("rejects invalid email %s", async (email) => {
    await expect(
      createPendingOrder({
        ...input(),
        email,
      }),
    ).rejects.toThrow();

    expectNoSideEffects();
  });

  const cases = [
    ["name", ""],
    ["name", "123456"],
    ["name", "A".repeat(121)],
    ["name", "Anna\nMuster"],
    ["street", ""],
    ["street", "!!!"],
    ["street", "A".repeat(201)],
    ["zip", ""],
    ["zip", "22100"],
    ["zip", "69A0"],
    ["city", ""],
    ["city", "12345"],
    ["city", "A".repeat(101)],
    ["phone", "+41123"],
    ["phone", "+12025550123"],
    ["phone", "+41" + "9".repeat(40)],
    ["addressDetails", "A".repeat(121)],
    ["addressDetails", "Floor\nTwo"],
  ] as const;

  it.each(cases)(
    "rejects invalid address field %s: %s",
    async (field, value) => {
      const data = input();

      await expect(
        createPendingOrder({
          ...data,
          address: {
            ...data.address,
            [field]: value,
          },
        }),
      ).rejects.toThrow();

      expectNoSideEffects();
    },
  );

  it("allows valid data to reach the transaction boundary", async () => {
    await expect(
      createPendingOrder(input()),
    ).resolves.toEqual({
      id: "mock-order",
    });

    expect(mocks.computeCart).toHaveBeenCalledOnce();
    expect(mocks.transaction).toHaveBeenCalledOnce();
  });
});


describe("Order service normalized data contract", () => {
  const customerUpsert = vi.fn();
  const orderCreate = vi.fn();
  const storeUpdate = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();

    mocks.computeCart.mockReturnValue({
      subtotal: 10000,
      shipping: 0,
      total: 10000,
      vatAmount: 749,
      count: 1,
    });

    mocks.reserveStock.mockResolvedValue(true);

    storeUpdate.mockResolvedValue({
      orderCounter: 1,
    });

    customerUpsert.mockResolvedValue({
      id: "customer-1",
    });

    orderCreate.mockResolvedValue({
      id: "order-1",
    });

    mocks.transaction.mockImplementation(
      async (callback) =>
        callback({
          store: { update: storeUpdate },
          customer: { upsert: customerUpsert },
          order: { create: orderCreate },
        }),
    );
  });

  it("persists normalized contact and address data", async () => {
    const data = input();

    await createPendingOrder({
      ...data,
      email: "  customer@example.com  ",
      address: {
        ...data.address,
        name: "  Олена Коваль  ",
        street: "  Via Test 10  ",
        zip: " 6900 ",
        city: "  Lugano  ",
        phone: "079 123 45 67",
        addressDetails: "  Apartment 12  ",
      },
    });

    expect(customerUpsert).toHaveBeenCalledExactlyOnceWith({
      where: {
        storeId_email: {
          storeId: "test-store",
          email: "customer@example.com",
        },
      },
      update: {
        name: "Олена Коваль",
        phone: "+41791234567",
      },
      create: {
        storeId: "test-store",
        email: "customer@example.com",
        name: "Олена Коваль",
        phone: "+41791234567",
      },
    });

    expect(orderCreate).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: "customer@example.com",
          shippingAddress: {
            name: "Олена Коваль",
            street: "Via Test 10",
            zip: "6900",
            city: "Lugano",
            country: "CH",
            phone: "+41791234567",
            salutation: "ms",
            addressDetails: "Apartment 12",
          },
        }),
      }),
    );
  });

  it("accepts missing optional personal details", async () => {
    const data = input();

    await createPendingOrder({
      ...data,
      address: {
        name: "Test Customer",
        street: "Via Test 10",
        zip: "6900",
        city: "Lugano",
        country: "CH",
      },
    });

    const saved = orderCreate.mock.calls[0][0].data;

    expect(saved.shippingAddress.phone).toBeUndefined();
    expect(saved.shippingAddress.salutation).toBeUndefined();
    expect(saved.shippingAddress.addressDetails).toBeUndefined();
  });

  it("normalizes an empty optional phone", async () => {
    const data = input();

    await createPendingOrder({
      ...data,
      address: {
        ...data.address,
        phone: "   ",
      },
    });

    const saved = orderCreate.mock.calls[0][0].data;

    expect(saved.shippingAddress.phone).toBeUndefined();
  });

  it("rejects invalid salutation before opening a transaction", async () => {
    const data = input();

    await expect(
      createPendingOrder({
        ...data,
        address: {
          ...data.address,
          salutation: "unknown" as never,
        },
      }),
    ).rejects.toMatchObject({
      name: "OrderValidationError",
      fieldErrors: {
        salutation: "invalid",
      },
    });

    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.computeCart).not.toHaveBeenCalled();
  });

  it("returns a typed error with field codes", async () => {
    const data = input();

    const request = createPendingOrder({
      ...data,
      email: "private-invalid-email",
      address: {
        ...data.address,
        zip: "22100",
      },
    });

    await expect(request).rejects.toBeInstanceOf(
      OrderValidationError,
    );

    await expect(request).rejects.toMatchObject({
      name: "OrderValidationError",
      message: "Invalid order contact data",
      fieldErrors: {
        email: "email",
        zip: "zip",
      },
    });

    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.reserveStock).not.toHaveBeenCalled();
    expect(customerUpsert).not.toHaveBeenCalled();
    expect(orderCreate).not.toHaveBeenCalled();
    expect(storeUpdate).not.toHaveBeenCalled();
  });

  it("does not persist unknown address fields", async () => {
    const data = input();

    const address = {
      ...data.address,
      storeId: "foreign-store",
      total: 1,
      status: "PAID",
    };

    await createPendingOrder({
      ...data,
      address,
    });

    const saved = orderCreate.mock.calls[0][0].data;

    expect(saved.storeId).toBe("test-store");
    expect(saved.total).toBe(10000);

    expect(saved.shippingAddress).not.toHaveProperty("storeId");
    expect(saved.shippingAddress).not.toHaveProperty("total");
    expect(saved.shippingAddress).not.toHaveProperty("status");
  });
});


describe("Order service empty cart protection", () => {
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
      id: "mock-empty-order",
    });
  });

  it("rejects an empty cart before any order operation", async () => {
    await expect(
      createPendingOrder({
        ...input(),
        lines: [],
      }),
    ).rejects.toBeInstanceOf(EmptyCartError);

    expect(mocks.computeCart).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.reserveStock).not.toHaveBeenCalled();
    expect(mocks.releaseStock).not.toHaveBeenCalled();
  });
});
