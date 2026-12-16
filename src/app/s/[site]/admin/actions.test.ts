import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  platformFindUnique: vi.fn(),
  storeFindUnique: vi.fn(),
  getStore: vi.fn(),
  productFindFirst: vi.fn(),
  orderFindFirst: vi.fn(),
  transaction: vi.fn(),
  orderUpdateMany: vi.fn(),
  revalidatePath: vi.fn(),
  cancelOrderSafely: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
}));

vi.mock("server-only", () => ({}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: async () => {
        const user = await mocks.getCurrentUser();
        return user ? { user } : null;
      },
    },
  },
}));

vi.mock("@/lib/tenant", () => ({
  getStore: mocks.getStore,
}));

vi.mock("@/lib/db", () => ({
  db: {
    platformMembership: { findUnique: mocks.platformFindUnique },
    storeMembership: { findUnique: mocks.storeFindUnique },
    product: { findFirst: mocks.productFindFirst },
    order: {
      findFirst: mocks.orderFindFirst,
      updateMany: mocks.orderUpdateMany,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock("@/lib/orders", () => ({
  cancelOrderSafely: mocks.cancelOrderSafely,
}));

import { setOrderStatus, updateProduct } from "./actions";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getStore.mockResolvedValue({ id: "store-1" });
  mocks.getCurrentUser.mockResolvedValue(null);
  mocks.platformFindUnique.mockResolvedValue(null);
  mocks.storeFindUnique.mockResolvedValue(null);
});

describe("admin mutation roles", () => {
  const formData = () => new FormData();

  beforeEach(() => {
    mocks.getCurrentUser.mockResolvedValue({ id: "user-1" });
  });

  it.each(["STAFF", "MANAGER", null])("rejects store role %s", async (role) => {
    mocks.storeFindUnique.mockResolvedValue(role ? { role } : null);

    await expect(
      updateProduct("demo", "product-1", {}, formData()),
    ).rejects.toThrow("FORBIDDEN");

    expect(mocks.productFindFirst).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it.each(["OWNER"])("allows store role %s", async (role) => {
    mocks.storeFindUnique.mockResolvedValue({ role });

    await expect(
      updateProduct("demo", "missing-product", {}, formData()),
    ).rejects.toThrow("Product not found");

    expect(mocks.storeFindUnique).toHaveBeenCalledWith({
      where: {
        userId_storeId: { userId: "user-1", storeId: "store-1" },
      },
    });
    expect(mocks.productFindFirst).toHaveBeenCalled();
  });

  it.each(["OWNER", "ADMIN"])("allows platform role %s", async (role) => {
    mocks.platformFindUnique.mockResolvedValue({ role });

    await expect(
      updateProduct("demo", "missing-product", {}, formData()),
    ).rejects.toThrow("Product not found");

    expect(mocks.productFindFirst).toHaveBeenCalled();
  });

  it("rejects order changes for STAFF", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "STAFF" });

    await expect(
      setOrderStatus("demo", "order-1", formData()),
    ).rejects.toThrow("FORBIDDEN");

    expect(mocks.orderFindFirst).not.toHaveBeenCalled();
    expect(mocks.orderUpdateMany).not.toHaveBeenCalled();
  });
});

describe("admin mutation authorization", () => {
  it("rejects unauthorized product updates without modifying data", async () => {
    const formData = new FormData();

    await expect(
      updateProduct("demo", "product-1", {}, formData),
    ).rejects.toThrow("UNAUTHORIZED");

    expect(mocks.productFindFirst).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects unauthorized order updates without modifying data", async () => {
    const formData = new FormData();
    formData.set("status", "PAID");

    await expect(
      setOrderStatus("demo", "order-1", formData),
    ).rejects.toThrow("UNAUTHORIZED");

    expect(mocks.orderFindFirst).not.toHaveBeenCalled();
    expect(mocks.orderUpdateMany).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});


describe("Administrative order transition security", () => {
  beforeEach(() => {
    mocks.getCurrentUser.mockResolvedValue({ id: "user-1" });
    mocks.orderUpdateMany.mockResolvedValue({ count: 1 });
    mocks.cancelOrderSafely.mockResolvedValue(true);
  });

  function statusForm(status: string) {
    const data = new FormData();
    data.set("status", status);
    return data;
  }

  function expectNoMutation() {
    expect(mocks.orderUpdateMany).not.toHaveBeenCalled();
    expect(mocks.cancelOrderSafely).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  }

  it("rejects MANAGER cancellation before order lookup", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "MANAGER" });

    await expect(
      setOrderStatus("demo", "order-1", statusForm("CANCELLED")),
    ).rejects.toThrow("FORBIDDEN");

    expect(mocks.orderFindFirst).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it.each(["PAID", "REFUNDED", "PENDING"])(
    "rejects unsupported manual transition to %s",
    async (status) => {
      mocks.storeFindUnique.mockResolvedValue({ role: "OWNER" });
      mocks.orderFindFirst.mockResolvedValue({
        id: "order-1",
        status: "FULFILLED",
      });

      await expect(
        setOrderStatus("demo", "order-1", statusForm(status)),
      ).rejects.toThrow("INVALID_ORDER_STATUS_TRANSITION");

      expectNoMutation();
    },
  );

  it.each(["OWNER", "MANAGER"])(
    "allows %s to fulfill a paid order",
    async (role) => {
      mocks.storeFindUnique.mockResolvedValue({ role });
      mocks.orderFindFirst.mockResolvedValue({
        id: "order-1",
        status: "PAID",
      });

      await setOrderStatus(
        "demo",
        "order-1",
        statusForm("FULFILLED"),
      );

      expect(mocks.orderUpdateMany).toHaveBeenCalledWith({
        where: {
          id: "order-1",
          storeId: "store-1",
          status: "PAID",
        },
        data: { status: "FULFILLED" },
      });

      expect(mocks.cancelOrderSafely).not.toHaveBeenCalled();
      expect(mocks.revalidatePath).toHaveBeenCalled();
    },
  );

  it("allows OWNER to cancel a pending order safely", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "OWNER" });
    mocks.orderFindFirst.mockResolvedValue({
      id: "order-1",
      status: "PENDING",
    });

    await setOrderStatus(
      "demo",
      "order-1",
      statusForm("CANCELLED"),
    );

    expect(mocks.cancelOrderSafely).toHaveBeenCalledWith(
      "store-1",
      "order-1",
    );

    expect(mocks.orderUpdateMany).not.toHaveBeenCalled();
  });

  it("rejects fulfillment of an unpaid order", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "MANAGER" });
    mocks.orderFindFirst.mockResolvedValue({
      id: "order-1",
      status: "PENDING",
    });

    await expect(
      setOrderStatus("demo", "order-1", statusForm("FULFILLED")),
    ).rejects.toThrow("INVALID_ORDER_STATUS_TRANSITION");

    expectNoMutation();
  });

  it("rejects orders outside the authorized store", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "MANAGER" });
    mocks.orderFindFirst.mockResolvedValue(null);

    await expect(
      setOrderStatus("demo", "foreign-order", statusForm("FULFILLED")),
    ).rejects.toThrow("Order not found");

    expect(mocks.orderFindFirst).toHaveBeenCalledWith({
      where: {
        id: "foreign-order",
        storeId: "store-1",
      },
    });

    expectNoMutation();
  });

  it("rejects concurrent order status changes", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "MANAGER" });
    mocks.orderFindFirst.mockResolvedValue({
      id: "order-1",
      status: "PAID",
    });
    mocks.orderUpdateMany.mockResolvedValue({ count: 0 });

    await expect(
      setOrderStatus("demo", "order-1", statusForm("FULFILLED")),
    ).rejects.toThrow("ORDER_STATUS_CHANGED");

    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("rejects unconfirmed cancellation", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "OWNER" });
    mocks.orderFindFirst.mockResolvedValue({
      id: "order-1",
      status: "PENDING",
    });
    mocks.cancelOrderSafely.mockResolvedValue(false);

    await expect(
      setOrderStatus("demo", "order-1", statusForm("CANCELLED")),
    ).rejects.toThrow("ORDER_CANCELLATION_NOT_CONFIRMED");

    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each(["OWNER", "ADMIN"])(
    "preserves platform %s cancellation access",
    async (role) => {
      mocks.platformFindUnique.mockResolvedValue({ role });
      mocks.orderFindFirst.mockResolvedValue({
        id: "order-1",
        status: "PENDING",
      });

      await setOrderStatus(
        "demo",
        "order-1",
        statusForm("CANCELLED"),
      );

      expect(mocks.cancelOrderSafely).toHaveBeenCalledWith(
        "store-1",
        "order-1",
      );
    },
  );
});
