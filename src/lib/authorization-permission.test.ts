import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  storeFindUnique: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("@/lib/auth", () => ({
  auth: { api: { getSession: mocks.getSession } },
}));

vi.mock("@/lib/db", () => ({
  db: {
    storeMembership: { findUnique: mocks.storeFindUnique },
  },
}));

import { requireStorePermission } from "./authorization";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getSession.mockResolvedValue({
    user: { id: "user-1" },
  });
  mocks.storeFindUnique.mockResolvedValue(null);
});

describe("Store permission authorization", () => {
  it("rejects unauthenticated users before querying membership", async () => {
    mocks.getSession.mockResolvedValue(null);

    await expect(
      requireStorePermission("store-1", "orders.read"),
    ).rejects.toThrow("UNAUTHORIZED");

    expect(mocks.storeFindUnique).not.toHaveBeenCalled();
  });

  it("rejects missing membership", async () => {
    await expect(
      requireStorePermission("store-1", "orders.read"),
    ).rejects.toThrow("FORBIDDEN");
  });

  it("checks membership using authenticated user and requested store", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "STAFF" });

    await requireStorePermission("store-1", "orders.read");

    expect(mocks.storeFindUnique).toHaveBeenCalledWith({
      where: {
        userId_storeId: {
          userId: "user-1",
          storeId: "store-1",
        },
      },
    });
  });

  it("allows STAFF to read orders", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "STAFF" });

    await expect(
      requireStorePermission("store-1", "orders.read"),
    ).resolves.toMatchObject({
      user: { id: "user-1" },
      membership: { role: "STAFF" },
    });
  });

  it("blocks STAFF from processing orders", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "STAFF" });

    await expect(
      requireStorePermission("store-1", "orders.process"),
    ).rejects.toThrow("FORBIDDEN");
  });

  it("blocks MANAGER from changing prices", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "MANAGER" });

    await expect(
      requireStorePermission("store-1", "products.managePrices"),
    ).rejects.toThrow("FORBIDDEN");
  });

  it("allows MANAGER to process orders", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "MANAGER" });

    await expect(
      requireStorePermission("store-1", "orders.process"),
    ).resolves.toMatchObject({
      membership: { role: "MANAGER" },
    });
  });

  it("allows OWNER to manage prices", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "OWNER" });

    await expect(
      requireStorePermission("store-1", "products.managePrices"),
    ).resolves.toMatchObject({
      membership: { role: "OWNER" },
    });
  });

  it("fails closed for unknown runtime roles", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "UNKNOWN" });

    await expect(
      requireStorePermission("store-1", "orders.read"),
    ).rejects.toThrow("FORBIDDEN");
  });
});
