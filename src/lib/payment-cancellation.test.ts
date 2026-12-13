import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  transaction: vi.fn(),
  retrieve: vi.fn(),
  expire: vi.fn(),
  releaseStock: vi.fn(),
  getStripe: vi.fn(),
}));

vi.mock("./db", () => ({
  db: {
    order: { findFirst: mocks.findFirst },
    $transaction: mocks.transaction,
  },
}));

vi.mock("./inventory", () => ({
  reserveStock: vi.fn(),
  releaseStock: mocks.releaseStock,
}));

vi.mock("./payments", () => ({
  getStripe: mocks.getStripe,
}));

import { cancelOrderSafely } from "./orders";

const order = {
  id: "order-1",
  storeId: "store-1",
  store: { slug: "demo" },
  total: 10900,
  currency: "CHF",
  status: "PENDING",
  paymentProvider: "stripe",
  paymentRef: "cs_test_123",
  items: [{ variantId: "variant-1", quantity: 2, stockAllocation: [{ levelId: "level-1", quantity: 2 }] }],
};

const session = {
  id: "cs_test_123",
  mode: "payment",
  status: "open",
  payment_status: "unpaid",
  metadata: { orderId: "order-1", store: "demo" },
  amount_total: 10900,
  currency: "chf",
};

beforeEach(() => {
  vi.resetAllMocks();

  mocks.findFirst.mockResolvedValue(order);
  mocks.findUnique.mockResolvedValue(order);
  mocks.updateMany.mockResolvedValue({ count: 1 });

  mocks.transaction.mockImplementation(async callback =>
    callback({
      order: {
        findUnique: mocks.findUnique,
        updateMany: mocks.updateMany,
      },
    }),
  );

  mocks.getStripe.mockReturnValue({
    checkout: {
      sessions: {
        retrieve: mocks.retrieve,
        expire: mocks.expire,
      },
    },
  });

  mocks.retrieve.mockResolvedValue(session);
  mocks.expire.mockResolvedValue({
    ...session,
    status: "expired",
  });
});

describe("Safe Stripe cancellation", () => {
  const cancel = () =>
    cancelOrderSafely("store-1", "order-1");

  function expectNoRelease() {
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.releaseStock).not.toHaveBeenCalled();
  }

  it("expires the session before releasing stock", async () => {
    expect(await cancel()).toBe(true);

    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: {
        id: "order-1",
        storeId: "store-1",
        status: "PENDING",
      },
      include: { store: { select: { slug: true } } },
    });

    expect(mocks.expire).toHaveBeenCalledWith("cs_test_123");
    expect(mocks.releaseStock).toHaveBeenCalledOnce();

    expect(mocks.expire.mock.invocationCallOrder[0])
      .toBeLessThan(
        mocks.releaseStock.mock.invocationCallOrder[0],
      );
  });

  it("rejects an order outside the current store", async () => {
    mocks.findFirst.mockResolvedValue(null);

    expect(await cancel()).toBe(false);
    expect(mocks.retrieve).not.toHaveBeenCalled();
    expectNoRelease();
  });

  it("protects orders still initializing payment", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order,
      paymentProvider: null,
      paymentRef: null,
    });

    expect(await cancel()).toBe(false);
    expect(mocks.retrieve).not.toHaveBeenCalled();
    expectNoRelease();
  });

  it("rejects cancellation without Stripe configuration", async () => {
    mocks.getStripe.mockReturnValue(null);

    expect(await cancel()).toBe(false);
    expectNoRelease();
  });

  it.each([
    { id: "cs_test_other" },
    { mode: "subscription" },
    { metadata: { orderId: "order-other", store: "demo" } },
    { metadata: { orderId: "order-1", store: "other" } },
    { amount_total: 1 },
    { currency: "eur" },
    { payment_status: "paid" },
    { payment_status: "no_payment_required" },
    { status: "complete" },
  ])("rejects incompatible session %j", async patch => {
    mocks.retrieve.mockResolvedValue({
      ...session,
      ...patch,
    });

    expect(await cancel()).toBe(false);
    expect(mocks.expire).not.toHaveBeenCalled();
    expectNoRelease();
  });

  it("accepts an already expired unpaid session", async () => {
    mocks.retrieve.mockResolvedValue({
      ...session,
      status: "expired",
    });

    expect(await cancel()).toBe(true);
    expect(mocks.expire).not.toHaveBeenCalled();
    expect(mocks.releaseStock).toHaveBeenCalledOnce();
  });

  it("does not release stock if payment wins the race", async () => {
    mocks.retrieve
      .mockResolvedValueOnce(session)
      .mockResolvedValueOnce({
        ...session,
        status: "complete",
        payment_status: "paid",
      });

    mocks.expire.mockRejectedValue(
      new Error("Session already completed"),
    );

    expect(await cancel()).toBe(false);
    expectNoRelease();
  });

  it("does not release stock if expiration is unconfirmed", async () => {
    mocks.expire.mockRejectedValue(
      new Error("Network failure"),
    );

    expect(await cancel()).toBe(false);
    expectNoRelease();
  });

  it("preserves stock when Stripe cannot be reached", async () => {
    mocks.retrieve.mockRejectedValue(
      new Error("Stripe unavailable"),
    );

    await expect(cancel()).rejects.toThrow(
      "Stripe unavailable",
    );

    expectNoRelease();
  });

  it("rejects an unexpected expiration response", async () => {
    mocks.expire.mockResolvedValue({
      ...session,
      status: "open",
    });

    expect(await cancel()).toBe(false);
    expectNoRelease();
  });

  it("does not release stock twice after a concurrent transition", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });

    expect(await cancel()).toBe(false);
    expect(mocks.releaseStock).not.toHaveBeenCalled();
  });
});


describe("Cancellation response identity", () => {
  it.each([
    { mode: "subscription" },
    { amount_total: 1 },
    { currency: "eur" },
    { metadata: { orderId: "other", store: "demo" } },
    { metadata: { orderId: "order-1", store: "other" } },
  ])("rejects incompatible expiration response %j", async patch => {
    mocks.expire.mockResolvedValue({
      ...session,
      status: "expired",
      ...patch,
    });

    expect(
      await cancelOrderSafely("store-1", "order-1"),
    ).toBe(false);

    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.releaseStock).not.toHaveBeenCalled();
  });
});
