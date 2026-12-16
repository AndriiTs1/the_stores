import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  platformFindUnique: vi.fn(),
  storeFindUnique: vi.fn(),
  sellerFindFirst: vi.fn(),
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
    platformMembership: {
      findUnique: mocks.platformFindUnique,
    },
    storeMembership: {
      findUnique: mocks.storeFindUnique,
    },
    sellerMembership: {
      findFirst: mocks.sellerFindFirst,
    },
  },
}));

import { getStoreAdminAccess } from "./authorization";
import {
  hasStorePermission,
  type StoreRole,
  type StorePermission,
} from "./store-role-policy";

beforeEach(() => {
  vi.resetAllMocks();

  mocks.getSession.mockResolvedValue({
    user: { id: "user-1" },
  });

  mocks.platformFindUnique.mockResolvedValue(null);
  mocks.storeFindUnique.mockResolvedValue(null);
  mocks.sellerFindFirst.mockResolvedValue(null);
});

describe("Store admin access", () => {
  it("rejects anonymous users without membership queries", async () => {
    mocks.getSession.mockResolvedValue(null);

    await expect(getStoreAdminAccess("store-1")).resolves.toEqual({
      allowed: false,
      reason: "UNAUTHORIZED",
    });

    expect(mocks.platformFindUnique).not.toHaveBeenCalled();
    expect(mocks.storeFindUnique).not.toHaveBeenCalled();
  });

  it("rejects authenticated customers without admin membership", async () => {
    await expect(getStoreAdminAccess("store-1")).resolves.toEqual({
      allowed: false,
      reason: "FORBIDDEN",
    });
  });

  it.each(["OWNER", "MANAGER", "STAFF"] as const)(
    "preserves store role %s",
    async (role) => {
      mocks.storeFindUnique.mockResolvedValue({ role });

      await expect(getStoreAdminAccess("store-1")).resolves.toMatchObject({
        allowed: true,
        scope: "STORE",
        role,
        user: { id: "user-1" },
      });
    },
  );

  it.each(["OWNER", "ADMIN"] as const)(
    "preserves platform %s access without store membership",
    async (role) => {
      mocks.platformFindUnique.mockResolvedValue({ role });

      await expect(getStoreAdminAccess("store-1")).resolves.toMatchObject({
        allowed: true,
        scope: "PLATFORM",
        role: "OWNER",
      });
    },
  );

  it("preserves platform privileges over local STAFF membership", async () => {
    mocks.platformFindUnique.mockResolvedValue({ role: "ADMIN" });
    mocks.storeFindUnique.mockResolvedValue({ role: "STAFF" });

    await expect(getStoreAdminAccess("store-1")).resolves.toMatchObject({
      allowed: true,
      scope: "PLATFORM",
      role: "OWNER",
    });
  });

  it("does not accept seller membership as store admin access", async () => {
    mocks.sellerFindFirst.mockResolvedValue({ role: "OWNER" });

    await expect(getStoreAdminAccess("store-1")).resolves.toEqual({
      allowed: false,
      reason: "FORBIDDEN",
    });

    expect(mocks.sellerFindFirst).not.toHaveBeenCalled();
  });

  it("rejects unknown platform roles", async () => {
    mocks.platformFindUnique.mockResolvedValue({ role: "UNKNOWN" });

    await expect(getStoreAdminAccess("store-1")).resolves.toEqual({
      allowed: false,
      reason: "FORBIDDEN",
    });
  });

  it("rejects unknown store roles", async () => {
    mocks.storeFindUnique.mockResolvedValue({ role: "UNKNOWN" });

    await expect(getStoreAdminAccess("store-1")).resolves.toEqual({
      allowed: false,
      reason: "FORBIDDEN",
    });
  });

  it("scopes membership queries to authenticated identity", async () => {
    await getStoreAdminAccess("store-2");

    expect(mocks.platformFindUnique).toHaveBeenCalledWith({
      where: { userId: "user-1" },
    });

    expect(mocks.storeFindUnique).toHaveBeenCalledWith({
      where: {
        userId_storeId: {
          userId: "user-1",
          storeId: "store-2",
        },
      },
    });
  });

  it("does not reuse membership across stores", async () => {
    mocks.storeFindUnique.mockImplementation(
      async ({ where }) =>
        where.userId_storeId.storeId === "store-1"
          ? { role: "OWNER" }
          : null,
    );

    await expect(getStoreAdminAccess("store-1")).resolves.toMatchObject({
      allowed: true,
      scope: "STORE",
      role: "OWNER",
    });

    await expect(getStoreAdminAccess("store-2")).resolves.toEqual({
      allowed: false,
      reason: "FORBIDDEN",
    });
  });

  it("does not grant access when membership lookup fails", async () => {
    mocks.storeFindUnique.mockRejectedValue(
      new Error("DATABASE_UNAVAILABLE"),
    );

    await expect(
      getStoreAdminAccess("store-1"),
    ).rejects.toThrow("DATABASE_UNAVAILABLE");
  });
});

describe("Store permission runtime safety", () => {
  it.each([
    "UNKNOWN",
    "__proto__",
    "constructor",
    "toString",
    "hasOwnProperty",
    "",
  ])("rejects invalid role %s", (role) => {
    expect(
      hasStorePermission(role as StoreRole, "orders.read"),
    ).toBe(false);
  });

  it.each(["OWNER", "MANAGER", "STAFF"] as const)(
    "rejects unknown permissions for %s",
    (role) => {
      expect(
        hasStorePermission(
          role,
          "unknown.permission" as StorePermission,
        ),
      ).toBe(false);
    },
  );
});
