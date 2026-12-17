import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createFixture: vi.fn(),
  assertDatabaseOperation: vi.fn(),
  findStore: vi.fn(),
  createMembership: vi.fn(),
  cleanup: vi.fn(),
}));

vi.mock("./auth-http-test-fixture", () => ({
  createAuthHttpTestFixture: mocks.createFixture,
}));

vi.mock("../../prisma/database-environment-guard", async (importOriginal) => ({
  ...await importOriginal<
    typeof import("../../prisma/database-environment-guard")
  >(),
  assertDatabaseOperation: mocks.assertDatabaseOperation,
}));

import {
  createAdminHttpTestFixture,
} from "./admin-http-test-fixture";
import type { StoreRole } from "./store-role-policy";

beforeEach(() => {
  vi.resetAllMocks();

  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("RUN_ADMIN_HTTP_DEV_TESTS", "1");
  vi.stubEnv("RUN_AUTH_THROTTLE_HTTP_DEV_TESTS", "1");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);

  mocks.createFixture.mockResolvedValue({
    userId: "synthetic-user",
    cleanup: mocks.cleanup,
    db: {
      store: {
        findUniqueOrThrow: mocks.findStore,
      },
      storeMembership: {
        create: mocks.createMembership,
      },
    },
  });

  mocks.findStore.mockResolvedValue({
    id: "synthetic-store",
    slug: "demo",
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Administrative HTTP fixture safety", () => {
  it.each([
    ["RUN_ADMIN_HTTP_DEV_TESTS", "0"],
    ["RUN_AUTH_THROTTLE_HTTP_DEV_TESTS", "0"],
    ["NODE_ENV", "production"],
    ["NODE_ENV", "test"],
    ["VERCEL", "1"],
    ["VERCEL_ENV", "preview"],
    ["VERCEL_ENV", "production"],
  ])("rejects unsafe environment %s=%s", async (key, value) => {
    vi.stubEnv(key, value);

    await expect(
      createAdminHttpTestFixture("STAFF"),
    ).rejects.toThrow("ADMIN_HTTP_FIXTURE_NOT_ALLOWED");

    expect(mocks.createFixture).not.toHaveBeenCalled();
    expect(mocks.createMembership).not.toHaveBeenCalled();
  });

  it("rejects unknown roles before creating users", async () => {
    await expect(
      createAdminHttpTestFixture("UNKNOWN" as StoreRole),
    ).rejects.toThrow("INVALID_SYNTHETIC_STORE_ROLE");

    expect(mocks.createFixture).not.toHaveBeenCalled();
  });

  it.each(["OWNER", "MANAGER", "STAFF"] as const)(
    "assigns only the requested %s role",
    async (role) => {
      const fixture = await createAdminHttpTestFixture(role);

      expect(mocks.assertDatabaseOperation)
        .toHaveBeenCalledWith(process.env, "development");

      expect(mocks.findStore).toHaveBeenCalledWith({
        where: { slug: "demo" },
        select: { id: true, slug: true },
      });

      expect(mocks.createMembership).toHaveBeenCalledExactlyOnceWith({
        data: {
          userId: "synthetic-user",
          storeId: "synthetic-store",
          role,
        },
      });

      expect(fixture.role).toBe(role);
      expect(fixture.storeId).toBe("synthetic-store");
      expect(fixture.storeSlug).toBe("demo");
      expect(fixture.cleanup).toBe(mocks.cleanup);
      expect(mocks.cleanup).not.toHaveBeenCalled();
    },
  );

  it("cleans up if the database safety guard rejects", async () => {
    mocks.assertDatabaseOperation.mockImplementation(() => {
      throw new Error("UNSAFE_DATABASE");
    });

    await expect(
      createAdminHttpTestFixture("STAFF"),
    ).rejects.toThrow("UNSAFE_DATABASE");

    expect(mocks.createMembership).not.toHaveBeenCalled();
    expect(mocks.cleanup).toHaveBeenCalledOnce();
  });

  it("cleans up if the demo store is missing", async () => {
    mocks.findStore.mockRejectedValue(
      new Error("STORE_NOT_FOUND"),
    );

    await expect(
      createAdminHttpTestFixture("STAFF"),
    ).rejects.toThrow("STORE_NOT_FOUND");

    expect(mocks.createMembership).not.toHaveBeenCalled();
    expect(mocks.cleanup).toHaveBeenCalledOnce();
  });

  it("cleans up if membership creation fails", async () => {
    mocks.createMembership.mockRejectedValue(
      new Error("MEMBERSHIP_CREATION_FAILED"),
    );

    await expect(
      createAdminHttpTestFixture("STAFF"),
    ).rejects.toThrow("MEMBERSHIP_CREATION_FAILED");

    expect(mocks.cleanup).toHaveBeenCalledOnce();
  });
});
