import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { Store } from "./tenant";
import type { CartLine } from "./cart";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  reserveStock: vi.fn(),
  releaseStock: vi.fn(),
  lock: vi.fn(),
  findUnique: vi.fn(),
  create: vi.fn(),
  storeUpdate: vi.fn(),
  customerUpsert: vi.fn(),
}));

vi.mock("./db", () => ({
  db: { $transaction: mocks.transaction },
}));

vi.mock("./inventory", () => ({
  reserveStock: mocks.reserveStock,
  releaseStock: mocks.releaseStock,
}));

import {
  CheckoutConflictError,
  createPendingOrder,
  OutOfStockError,
} from "./orders";

function input() {
  return {
    store: {
      id: "store-1",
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
    checkout: {
      key: "checkout-1",
      fingerprint: "fingerprint-1",
      paymentOrigin: "https://example.com",
    },
  };
}

const existing = {
  id: "order-1",
  checkoutFingerprint: "fingerprint-1",
  paymentOrigin: "https://example.com",
  status: "PENDING",
  items: [],
};

beforeEach(() => {
  vi.resetAllMocks();

  mocks.lock.mockResolvedValue([{ locked: 1 }]);
  mocks.findUnique.mockResolvedValue(null);
  mocks.reserveStock.mockImplementation(
    async (_tx, _storeId, _variantId, quantity, allocation) => {
      allocation.push({
        levelId: "level-1",
        quantity,
      });
      return true;
    },
  );
  mocks.storeUpdate.mockResolvedValue({ orderCounter: 1 });
  mocks.customerUpsert.mockResolvedValue({ id: "customer-1" });
  mocks.create.mockResolvedValue(existing);

  mocks.transaction.mockImplementation(
    async callback => callback({
      $queryRaw: mocks.lock,
      order: {
        findUnique: mocks.findUnique,
        create: mocks.create,
      },
      store: { update: mocks.storeUpdate },
      customer: { upsert: mocks.customerUpsert },
    }),
  );
});

function expectNoNewOrder() {
  expect(mocks.reserveStock).not.toHaveBeenCalled();
  expect(mocks.storeUpdate).not.toHaveBeenCalled();
  expect(mocks.customerUpsert).not.toHaveBeenCalled();
  expect(mocks.create).not.toHaveBeenCalled();
}

describe("Order checkout idempotency", () => {
  it("creates a new checkout order", async () => {
    await expect(
      createPendingOrder(input()),
    ).resolves.toEqual(existing);

    expect(mocks.create).toHaveBeenCalledOnce();

    expect(mocks.reserveStock)
      .toHaveBeenCalledExactlyOnceWith(
        expect.anything(),
        "store-1",
        "variant-1",
        1,
        [{ levelId: "level-1", quantity: 1 }],
      );

    expect(
      mocks.create.mock.calls[0][0].data.items.create[0]
        .stockAllocation,
    ).toEqual([
      { levelId: "level-1", quantity: 1 },
    ]);
  });

  it("locks the checkout before reading or reserving", async () => {
    await createPendingOrder(input());

    const lock = mocks.lock.mock.invocationCallOrder[0];
    const read = mocks.findUnique.mock.invocationCallOrder[0];
    const reserve = mocks.reserveStock.mock.invocationCallOrder[0];

    expect(lock).toBeLessThan(read);
    expect(read).toBeLessThan(reserve);
  });

  it("scopes the checkout lookup to the store", async () => {
    await createPendingOrder(input());

    expect(mocks.findUnique).toHaveBeenCalledExactlyOnceWith({
      where: {
        storeId_checkoutKey: {
          storeId: "store-1",
          checkoutKey: "checkout-1",
        },
      },
      include: { items: true },
    });
  });

  it("uses a different lock scope for another store", async () => {
    const first = input();
    const second = input();

    second.store.id = "store-2";

    await createPendingOrder(first);
    await createPendingOrder(second);

    expect(mocks.lock.mock.calls[0][1])
      .not.toBe(mocks.lock.mock.calls[1][1]);
  });

  it("persists stable checkout parameters", async () => {
    const before = Date.now();

    await createPendingOrder(input());

    const data = mocks.create.mock.calls[0][0].data;

    expect(data.checkoutKey).toBe("checkout-1");
    expect(data.checkoutFingerprint).toBe("fingerprint-1");
    expect(data.paymentOrigin).toBe("https://example.com");

    expect(data.paymentExpiresAt).toBeInstanceOf(Date);

    expect(data.paymentExpiresAt.getTime())
      .toBeGreaterThanOrEqual(before + 3599000);

    expect(data.paymentExpiresAt.getTime())
      .toBeLessThanOrEqual(Date.now() + 3600000);
  });

  it("reuses an existing checkout without reserving again", async () => {
    mocks.findUnique.mockResolvedValue(existing);

    await expect(
      createPendingOrder(input()),
    ).resolves.toEqual(existing);

    expectNoNewOrder();
  });

  it("rejects changed checkout data", async () => {
    mocks.findUnique.mockResolvedValue({
      ...existing,
      checkoutFingerprint: "different",
    });

    await expect(
      createPendingOrder(input()),
    ).rejects.toBeInstanceOf(CheckoutConflictError);

    expectNoNewOrder();
  });

  it("rejects a changed payment origin", async () => {
    mocks.findUnique.mockResolvedValue({
      ...existing,
      paymentOrigin: "https://other.example.com",
    });

    await expect(
      createPendingOrder(input()),
    ).rejects.toBeInstanceOf(CheckoutConflictError);

    expectNoNewOrder();
  });

  it("does not create an order when stock is unavailable", async () => {
    mocks.reserveStock.mockResolvedValue(false);

    await expect(
      createPendingOrder(input()),
    ).rejects.toBeInstanceOf(OutOfStockError);

    expect(mocks.create).not.toHaveBeenCalled();
    expect(mocks.customerUpsert).not.toHaveBeenCalled();
  });

  it("fails closed when the transaction lock fails", async () => {
    mocks.lock.mockRejectedValue(new Error("LOCK_FAILURE"));

    await expect(
      createPendingOrder(input()),
    ).rejects.toThrow("LOCK_FAILURE");

    expect(mocks.findUnique).not.toHaveBeenCalled();
    expectNoNewOrder();
  });

  it("fails closed when the checkout lookup fails", async () => {
    mocks.findUnique.mockRejectedValue(
      new Error("LOOKUP_FAILURE"),
    );

    await expect(
      createPendingOrder(input()),
    ).rejects.toThrow("LOOKUP_FAILURE");

    expectNoNewOrder();
  });
});
