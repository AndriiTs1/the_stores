import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type { Prisma } from "@/generated/prisma/client";
import {
  reserveStock,
  releaseStock,
  type StockAllocation,
} from "./inventory";

const findMany = vi.fn();
const updateMany = vi.fn();

const tx = {
  inventoryLevel: { findMany, updateMany },
} as unknown as Prisma.TransactionClient;

const scope = {
  variantId: "variant-1",
  variant: {
    product: {
      storeId: "store-1",
      status: "ACTIVE",
    },
  },
  location: {
    storeId: "store-1",
    sellsOnline: true,
  },
};

beforeEach(() => {
  vi.resetAllMocks();

  findMany.mockResolvedValue([
    { id: "level-1", quantity: 5 },
  ]);

  updateMany.mockResolvedValue({ count: 1 });
});

describe("Inventory reservation security", () => {
  it("restricts inventory reads to the current store", async () => {
    await reserveStock(tx, "store-1", "variant-1", 2);

    expect(findMany).toHaveBeenCalledExactlyOnceWith({
      where: {
        ...scope,
        quantity: { gt: 0 },
      },
      orderBy: { quantity: "desc" },
    });
  });

  it("restricts atomic updates to the current store", async () => {
    await reserveStock(tx, "store-1", "variant-1", 2);

    expect(updateMany).toHaveBeenCalledExactlyOnceWith({
      where: {
        id: "level-1",
        ...scope,
        quantity: { gte: 2 },
      },
      data: { quantity: { decrement: 2 } },
    });
  });

  it("reserves the requested quantity", async () => {
    await expect(
      reserveStock(tx, "store-1", "variant-1", 2),
    ).resolves.toBe(true);
  });

  it("can reserve the last available unit", async () => {
    findMany.mockResolvedValue([
      { id: "level-1", quantity: 1 },
    ]);

    await expect(
      reserveStock(tx, "store-1", "variant-1", 1),
    ).resolves.toBe(true);
  });

  it("rejects unavailable inventory", async () => {
    findMany.mockResolvedValue([]);

    await expect(
      reserveStock(tx, "store-1", "variant-1", 1),
    ).resolves.toBe(false);

    expect(updateMany).not.toHaveBeenCalled();
  });

  it("rejects insufficient inventory", async () => {
    await expect(
      reserveStock(tx, "store-1", "variant-1", 6),
    ).resolves.toBe(false);
  });

  it("rejects a lost concurrent stock update", async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await expect(
      reserveStock(tx, "store-1", "variant-1", 2),
    ).resolves.toBe(false);
  });

  it.each([
    0,
    -1,
    1.5,
    NaN,
    Infinity,
    Number.MAX_SAFE_INTEGER + 1,
  ])("rejects invalid quantity %s", async quantity => {
    await expect(
      reserveStock(tx, "store-1", "variant-1", quantity),
    ).resolves.toBe(false);

    expect(findMany).not.toHaveBeenCalled();
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("rejects a missing store identifier", async () => {
    await expect(
      reserveStock(tx, "", "variant-1", 1),
    ).resolves.toBe(false);

    expect(findMany).not.toHaveBeenCalled();
  });

  it("rejects a missing variant identifier", async () => {
    await expect(
      reserveStock(tx, "store-1", "", 1),
    ).resolves.toBe(false);

    expect(findMany).not.toHaveBeenCalled();
  });

  it("propagates database failures", async () => {
    updateMany.mockRejectedValue(
      new Error("DATABASE_FAILURE"),
    );

    await expect(
      reserveStock(tx, "store-1", "variant-1", 1),
    ).rejects.toThrow("DATABASE_FAILURE");
  });
});


describe("Exact stock allocation", () => {

  it("preserves stock priority while acquiring locks by level id", async () => {
    findMany.mockResolvedValue([
      { id: "level-z", quantity: 5 },
      { id: "level-a", quantity: 2 },
    ]);

    const allocation: StockAllocation[] = [];

    expect(await reserveStock(
      tx, "store-1", "variant-1", 6, allocation,
    )).toBe(true);

    expect(updateMany.mock.calls.map(
      ([args]) => args.where.id,
    )).toEqual(["level-a", "level-z"]);

    expect(allocation).toEqual([
      { levelId: "level-z", quantity: 5 },
      { levelId: "level-a", quantity: 1 },
    ]);
  });

  it("uses a stable tie breaker for equal stock quantities", async () => {
    findMany.mockResolvedValue([
      { id: "level-z", quantity: 3 },
      { id: "level-a", quantity: 3 },
    ]);

    const allocation: StockAllocation[] = [];

    expect(await reserveStock(
      tx, "store-1", "variant-1", 2, allocation,
    )).toBe(true);

    expect(allocation).toEqual([
      { levelId: "level-a", quantity: 2 },
    ]);
  });

  it("stops immediately after a conflicting inventory update", async () => {
    findMany.mockResolvedValue([
      { id: "level-z", quantity: 5 },
      { id: "level-a", quantity: 2 },
    ]);

    updateMany.mockResolvedValueOnce({ count: 0 });

    const allocation: StockAllocation[] = [];

    expect(await reserveStock(
      tx, "store-1", "variant-1", 6, allocation,
    )).toBe(false);

    expect(updateMany).toHaveBeenCalledOnce();
    expect(allocation).toEqual([]);
  });

  it("records the original inventory record", async () => {
    const allocation: StockAllocation[] = [];

    expect(
      await reserveStock(
        tx, "store-1", "variant-1", 2, allocation,
      ),
    ).toBe(true);

    expect(allocation).toEqual([
      { levelId: "level-1", quantity: 2 },
    ]);
  });

  it("records the complete reservation distribution", async () => {
    findMany.mockResolvedValue([
      { id: "level-1", quantity: 3 },
      { id: "level-2", quantity: 2 },
    ]);

    const allocation: StockAllocation[] = [];

    expect(
      await reserveStock(
        tx, "store-1", "variant-1", 4, allocation,
      ),
    ).toBe(true);

    expect(allocation).toEqual([
      { levelId: "level-1", quantity: 3 },
      { levelId: "level-2", quantity: 1 },
    ]);
  });

  it("does not mutate insufficient inventory", async () => {
    const allocation: StockAllocation[] = [];

    expect(
      await reserveStock(
        tx, "store-1", "variant-1", 6, allocation,
      ),
    ).toBe(false);

    expect(allocation).toEqual([]);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("does not publish an incomplete reservation", async () => {
    findMany.mockResolvedValue([
      { id: "level-1", quantity: 3 },
      { id: "level-2", quantity: 2 },
    ]);

    updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    const allocation: StockAllocation[] = [];

    expect(
      await reserveStock(
        tx, "store-1", "variant-1", 4, allocation,
      ),
    ).toBe(false);

    expect(allocation).toEqual([]);
  });

  it("restores the exact original inventory record", async () => {
    await releaseStock(
      tx, "store-1", "variant-1", 2,
      [{ levelId: "level-1", quantity: 2 }],
    );

    expect(updateMany).toHaveBeenCalledExactlyOnceWith({
      where: {
        id: "level-1",
        variantId: "variant-1",
        variant: { product: { storeId: "store-1" } },
        location: { storeId: "store-1" },
      },
      data: {
        quantity: { increment: 2 },
      },
    });

    expect(findMany).not.toHaveBeenCalled();
  });

  it("restores each original quantity separately", async () => {
    await releaseStock(
      tx, "store-1", "variant-1", 4,
      [
        { levelId: "level-2", quantity: 1 },
        { levelId: "level-1", quantity: 3 },
      ],
    );

    expect(updateMany).toHaveBeenCalledTimes(2);

    expect(updateMany.mock.calls[0][0].where.id)
      .toBe("level-1");

    expect(updateMany.mock.calls[0][0].data.quantity.increment)
      .toBe(3);

    expect(updateMany.mock.calls[1][0].where.id)
      .toBe("level-2");

    expect(updateMany.mock.calls[1][0].data.quantity.increment)
      .toBe(1);
  });

  it.each([
    { allocation: null },
    { allocation: undefined },
    { allocation: [] },
    { allocation: {} },
    { allocation: [null] },
    { allocation: [{ levelId: "", quantity: 2 }] },
    { allocation: [{ levelId: "level-1", quantity: 0 }] },
    { allocation: [{ levelId: "level-1", quantity: -2 }] },
    { allocation: [{ levelId: "level-1", quantity: 1.5 }] },
    { allocation: [{ levelId: "level-1", quantity: "2" }] },
    { allocation: [{ levelId: "level-1", quantity: 3 }] },
    {
      allocation: [
        { levelId: "level-1", quantity: 1 },
        { levelId: "level-1", quantity: 1 },
      ],
    },
  ])("rejects invalid allocation %j", async ({ allocation }) => {
    await expect(
      releaseStock(
        tx, "store-1", "variant-1", 2, allocation,
      ),
    ).rejects.toThrow("INVALID_STOCK_ALLOCATION");

    expect(updateMany).not.toHaveBeenCalled();
  });

  it("rejects a missing or foreign inventory record", async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await expect(
      releaseStock(
        tx, "store-1", "variant-1", 2,
        [{ levelId: "level-1", quantity: 2 }],
      ),
    ).rejects.toThrow("STOCK_RESTORE_FAILED");
  });

  it("propagates restoration database failures", async () => {
    updateMany.mockRejectedValue(
      new Error("DATABASE_FAILURE"),
    );

    await expect(
      releaseStock(
        tx, "store-1", "variant-1", 2,
        [{ levelId: "level-1", quantity: 2 }],
      ),
    ).rejects.toThrow("DATABASE_FAILURE");
  });
});
