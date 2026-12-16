import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createFixture: vi.fn(),
  assertDatabaseOperation: vi.fn(),
  findUser: vi.fn(),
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
  createCustomerHttpTestFixture,
} from "./customer-http-test-fixture";

const {
  assertDatabaseOperation: realAssertDatabaseOperation,
  DATABASE_HOSTS,
} = await vi.importActual<
  typeof import("../../prisma/database-environment-guard")
>("../../prisma/database-environment-guard");

const USER_A = "0b8e8a52-4c1e-4d0e-9d3a-0f6a8c2b1e01";
const USER_B = "7f3c2d14-9a6b-4e5f-8c7d-1a2b3c4d5e02";

function syntheticFixture(userId = USER_A) {
  return {
    userId,
    accountId: `account-${userId}`,
    email: `throttle-http-${userId}@example.invalid`,
    password: `synthetic-password-${userId}`,
    key: `key-${userId}`,
    base: "http://localhost:3000",
    cleanup: mocks.cleanup,
    db: {
      user: {
        findUnique: mocks.findUser,
      },
    },
  };
}

function storedUser(
  userId = USER_A,
  overrides: Record<string, unknown> = {},
) {
  return {
    email: `throttle-http-${userId}@example.invalid`,
    emailVerified: true,
    _count: {
      platformMemberships: 0,
      storeMemberships: 0,
      sellerMemberships: 0,
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetAllMocks();

  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("RUN_ACCOUNT_HTTP_DEV_TESTS", "1");
  vi.stubEnv("RUN_AUTH_THROTTLE_HTTP_DEV_TESTS", "1");
  vi.stubEnv("VERCEL", undefined);
  vi.stubEnv("VERCEL_ENV", undefined);

  mocks.createFixture.mockResolvedValue(syntheticFixture());
  mocks.findUser.mockResolvedValue(storedUser());
  mocks.cleanup.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Customer HTTP fixture safety", () => {
  it("creates a verified customer without roles in DEV", async () => {
    const fixture = await createCustomerHttpTestFixture();

    expect(mocks.createFixture).toHaveBeenCalledOnce();

    expect(mocks.assertDatabaseOperation)
      .toHaveBeenCalledWith(process.env, "development");

    expect(mocks.findUser).toHaveBeenCalledExactlyOnceWith({
      where: { id: USER_A },
      select: {
        email: true,
        emailVerified: true,
        _count: {
          select: {
            platformMemberships: true,
            storeMemberships: true,
            sellerMemberships: true,
          },
        },
      },
    });

    expect(fixture.userId).toBe(USER_A);
    expect(fixture.email).toBe(`throttle-http-${USER_A}@example.invalid`);
    expect(mocks.cleanup).not.toHaveBeenCalled();
  });

  it.each([
    ["RUN_ACCOUNT_HTTP_DEV_TESTS", undefined],
    ["RUN_ACCOUNT_HTTP_DEV_TESTS", "0"],
    ["RUN_AUTH_THROTTLE_HTTP_DEV_TESTS", "0"],
    ["NODE_ENV", "production"],
    ["NODE_ENV", "test"],
    ["VERCEL", "1"],
    ["VERCEL_ENV", "preview"],
    ["VERCEL_ENV", "production"],
  ])("rejects unsafe environment %s=%s", async (key, value) => {
    vi.stubEnv(key, value);

    await expect(
      createCustomerHttpTestFixture(),
    ).rejects.toThrow("CUSTOMER_HTTP_FIXTURE_NOT_ALLOWED");

    expect(mocks.createFixture).not.toHaveBeenCalled();
    expect(mocks.findUser).not.toHaveBeenCalled();
  });

  it.each([
    ["production", `postgresql://u:p@${DATABASE_HOSTS.production}/neondb?sslmode=verify-full`, "PRODUCTION_DATABASE_FORBIDDEN"],
    ["preview", `postgresql://u:p@${DATABASE_HOSTS.preview}/neondb?sslmode=verify-full`, "DATABASE_ENVIRONMENT_MISMATCH"],
    ["test", `postgresql://u:p@${DATABASE_HOSTS.test}/neondb?sslmode=verify-full`, "DATABASE_ENVIRONMENT_MISMATCH"],
    ["release-test", "postgresql://u:p@ep-bold-cake-b97lhegs.c-7.eu-central-1.aws.neon.tech/neondb?sslmode=verify-full", "DATABASE_ENVIRONMENT_MISMATCH"],
  ])("rejects the %s database and removes the synthetic user", async (_, url, code) => {
    vi.stubEnv("DATABASE_URL", url);
    mocks.assertDatabaseOperation.mockImplementation(
      realAssertDatabaseOperation,
    );

    await expect(
      createCustomerHttpTestFixture(),
    ).rejects.toThrow(code);

    expect(mocks.findUser).not.toHaveBeenCalled();
    expect(mocks.cleanup).toHaveBeenCalledOnce();
  });

  it("does not clean up when the shared fixture refuses to create a user", async () => {
    mocks.createFixture.mockRejectedValue(
      new Error("AUTH_HTTP_FIXTURE_NOT_ALLOWED"),
    );

    await expect(
      createCustomerHttpTestFixture(),
    ).rejects.toThrow("AUTH_HTTP_FIXTURE_NOT_ALLOWED");

    expect(mocks.cleanup).not.toHaveBeenCalled();
  });

  it.each([
    "platformMemberships",
    "storeMemberships",
    "sellerMemberships",
  ])("rejects a customer with %s", async (relation) => {
    mocks.findUser.mockResolvedValue(storedUser(USER_A, {
      _count: {
        platformMemberships: 0,
        storeMemberships: 0,
        sellerMemberships: 0,
        [relation]: 1,
      },
    }));

    await expect(
      createCustomerHttpTestFixture(),
    ).rejects.toThrow("SYNTHETIC_CUSTOMER_HAS_ROLES");

    expect(mocks.cleanup).toHaveBeenCalledOnce();
  });

  it.each([
    ["a non-UUID id", { userId: "admin" }, storedUser()],
    ["a real email domain", { email: `${USER_A}@gmail.com` }, storedUser()],
    ["an email of another id", { email: `throttle-http-${USER_B}@example.invalid` }, storedUser()],
    ["a missing stored user", {}, null],
    ["a different stored email", {}, storedUser(USER_B)],
    ["an unverified stored email", {}, storedUser(USER_A, { emailVerified: false })],
  ])("rejects %s and removes the synthetic user", async (_, created, stored) => {
    mocks.createFixture.mockResolvedValue({
      ...syntheticFixture(),
      ...created,
    });
    mocks.findUser.mockResolvedValue(stored);

    await expect(
      createCustomerHttpTestFixture(),
    ).rejects.toThrow("SYNTHETIC_CUSTOMER_IDENTITY_INVALID");

    expect(mocks.cleanup).toHaveBeenCalledOnce();
  });

  it("keeps separate identities for separate customers", async () => {
    mocks.createFixture
      .mockResolvedValueOnce(syntheticFixture(USER_A))
      .mockResolvedValueOnce(syntheticFixture(USER_B));
    mocks.findUser
      .mockResolvedValueOnce(storedUser(USER_A))
      .mockResolvedValueOnce(storedUser(USER_B));

    const a = await createCustomerHttpTestFixture();
    const b = await createCustomerHttpTestFixture();

    expect(a.userId).not.toBe(b.userId);
    expect(a.email).not.toBe(b.email);
    expect(a.password).not.toBe(b.password);
    expect(a.cleanup).not.toBe(b.cleanup);
  });

  it("offers no way to choose which user is removed", async () => {
    const fixture = await createCustomerHttpTestFixture();

    expect(fixture.cleanup.length).toBe(0);

    await (fixture.cleanup as (...args: unknown[]) => Promise<void>)(
      USER_B,
      `throttle-http-${USER_B}@example.invalid`,
    );

    expect(mocks.cleanup).toHaveBeenCalledExactlyOnceWith();
  });

  it("propagates an identity mismatch from the shared cleanup", async () => {
    mocks.cleanup.mockRejectedValueOnce(
      new Error("SYNTHETIC_USER_IDENTITY_MISMATCH"),
    );

    const fixture = await createCustomerHttpTestFixture();

    await expect(fixture.cleanup())
      .rejects.toThrow("SYNTHETIC_USER_IDENTITY_MISMATCH");
  });

  it("cleans up once for repeated and concurrent calls", async () => {
    const fixture = await createCustomerHttpTestFixture();

    await Promise.all([fixture.cleanup(), fixture.cleanup()]);
    await fixture.cleanup();

    expect(mocks.cleanup).toHaveBeenCalledOnce();
  });

  it("allows a retry after a failed cleanup", async () => {
    mocks.cleanup
      .mockRejectedValueOnce(new Error("CLEANUP_FAILED"))
      .mockResolvedValueOnce(undefined);

    const fixture = await createCustomerHttpTestFixture();

    await expect(fixture.cleanup()).rejects.toThrow("CLEANUP_FAILED");
    await fixture.cleanup();
    await fixture.cleanup();

    expect(mocks.cleanup).toHaveBeenCalledTimes(2);
  });

  it("never writes the password to the console", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const)
      .map((method) => vi.spyOn(console, method).mockImplementation(() => {}));

    mocks.findUser.mockResolvedValueOnce(storedUser())
      .mockResolvedValueOnce(storedUser(USER_A, {
        _count: {
          platformMemberships: 1,
          storeMemberships: 0,
          sellerMemberships: 0,
        },
      }));

    const fixture = await createCustomerHttpTestFixture();
    await fixture.cleanup();
    await createCustomerHttpTestFixture().catch(() => {});

    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
    }
  });
});
