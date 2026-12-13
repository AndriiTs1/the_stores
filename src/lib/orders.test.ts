import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  findUnique: vi.fn(),
  updateMany: vi.fn(),
  releaseStock: vi.fn(),
  orderUpdateMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    $transaction: mocks.transaction,
    order: { updateMany: mocks.orderUpdateMany },
  },
}));

vi.mock("@/lib/inventory", () => ({
  reserveStock: vi.fn(),
  releaseStock: mocks.releaseStock,
}));

import { cancelPendingOrder, markOrderPaid } from "./orders";

beforeEach(() => {
  vi.resetAllMocks();

  mocks.transaction.mockImplementation(async (callback) =>
    callback({
      order: {
        findUnique: mocks.findUnique,
        updateMany: mocks.updateMany,
      },
    }),
  );

  mocks.findUnique.mockResolvedValue({
    id: "order-1",
    storeId: "store-1",
    status: "PENDING",
    items: [{ variantId: "variant-1", quantity: 2, stockAllocation: [{ levelId: "level-1", quantity: 2 }] }],
  });

  mocks.updateMany.mockResolvedValue({ count: 1 });
});

describe("cancelPendingOrder", () => {

  it("restores variants in a stable lock order", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "order-1",
      storeId: "store-1",
      status: "PENDING",
      items: [
        {
          variantId: "variant-z",
          quantity: 1,
          stockAllocation: [
            { levelId: "level-z", quantity: 1 },
          ],
        },
        {
          variantId: "variant-a",
          quantity: 1,
          stockAllocation: [
            { levelId: "level-a", quantity: 1 },
          ],
        },
      ],
    });

    expect(await cancelPendingOrder("order-1")).toBe(true);

    expect(mocks.releaseStock.mock.calls.map(
      call => call[2],
    )).toEqual(["variant-a", "variant-z"]);
  });

  it("returns stock after claiming a pending order", async () => {
    await cancelPendingOrder("order-1");

    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: {
        id: "order-1",
        status: "PENDING",
        paymentProvider: null,
        paymentRef: null,
      },
      data: { status: "CANCELLED" },
    });

    expect(mocks.releaseStock).toHaveBeenCalledOnce();
    expect(mocks.releaseStock).toHaveBeenCalledWith(
      expect.anything(),
      "store-1",
      "variant-1",
      2,
      [{ levelId: "level-1", quantity: 2 }],
    );
  });

  it("does not release stock for an already cancelled order", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "order-1",
      storeId: "store-1",
      status: "CANCELLED",
      items: [],
    });

    await cancelPendingOrder("order-1");

    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.releaseStock).not.toHaveBeenCalled();
  });

  it("does not release stock when another operation claimed the order", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });

    await cancelPendingOrder("order-1");

    expect(mocks.releaseStock).not.toHaveBeenCalled();
  });
});

describe("Stripe cancellation protection", () => {
  beforeEach(() => {
    mocks.findUnique.mockResolvedValue({
      id: "order-1",
      storeId: "store-1",
      status: "PENDING",
      paymentProvider: "stripe",
      paymentRef: "cs_test_123",
      items: [{ variantId: "variant-1", quantity: 2, stockAllocation: [{ levelId: "level-1", quantity: 2 }] }],
    });
  });

  it("rejects cancellation without the Stripe reference", async () => {
    expect(await cancelPendingOrder("order-1")).toBe(false);
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.releaseStock).not.toHaveBeenCalled();
  });

  it("rejects cancellation for another Stripe session", async () => {
    expect(
      await cancelPendingOrder("order-1", "cs_test_other"),
    ).toBe(false);

    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.releaseStock).not.toHaveBeenCalled();
  });

  it("requires the matching payment reference in the atomic update", async () => {
    expect(
      await cancelPendingOrder("order-1", "cs_test_123"),
    ).toBe(true);

    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: {
        id: "order-1",
        status: "PENDING",
        paymentProvider: "stripe",
        paymentRef: "cs_test_123",
      },
      data: { status: "CANCELLED" },
    });

    expect(mocks.releaseStock).toHaveBeenCalledOnce();
  });

  it("does not release stock when the payment transition wins", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });

    expect(
      await cancelPendingOrder("order-1", "cs_test_123"),
    ).toBe(false);

    expect(mocks.releaseStock).not.toHaveBeenCalled();
  });
});

describe("markOrderPaid", () => {
  it("requires matching Stripe payment reference", async () => {
    await markOrderPaid("order-1", "stripe", "cs_test_123");

    expect(mocks.orderUpdateMany).toHaveBeenCalledWith({
      where: {
        id: "order-1",
        status: "PENDING",
        paymentProvider: "stripe",
        paymentRef: "cs_test_123",
      },
      data: {
        status: "PAID",
        paymentProvider: "stripe",
        paymentRef: "cs_test_123",
        paidAt: expect.any(Date),
      },
    });
  });

  it("requires an unbound order in local test mode", async () => {
    await markOrderPaid("order-1", "test", "test_order-1");

    expect(mocks.orderUpdateMany).toHaveBeenCalledWith({
      where: {
        id: "order-1",
        status: "PENDING",
        paymentProvider: null,
        paymentRef: null,
      },
      data: {
        status: "PAID",
        paymentProvider: "test",
        paymentRef: "test_order-1",
        paidAt: expect.any(Date),
      },
    });
  });

  it.each([
    ["order-1", "unknown", "ref-1"],
    ["order-1", "stripe", ""],
    ["order-1", "test", "   "],
    ["", "test", "ref-1"],
  ])("rejects invalid payment transition %#", async (
    orderId,
    provider,
    paymentRef,
  ) => {
    await expect(
      markOrderPaid(orderId, provider, paymentRef),
    ).rejects.toThrow("INVALID_PAYMENT_TRANSITION");

    expect(mocks.orderUpdateMany).not.toHaveBeenCalled();
  });
});
