import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { deleteMany, createKey } = vi.hoisted(() => ({
  deleteMany: vi.fn(),
  createKey: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/db", () => ({
  db: {
    authThrottle: {
      deleteMany,
    },
  },
}));

vi.mock("./auth-throttle-key", () => ({
  createAuthThrottleKey: createKey,
}));

import {
  resetAuthAccountThrottle,
} from "./auth-throttle-reset";

const email = "customer@example.invalid";
const key = "a".repeat(64);

const snapshot = {
  count: 4,
  generation: "11111111-1111-4111-8111-111111111111",
  expiresAt: new Date("2026-12-15T12:00:00.000Z"),
};

describe("resetAuthAccountThrottle", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    createKey.mockReturnValue(key);
    deleteMany.mockResolvedValue({ count: 1 });
  });

  it("returns true when the snapshot matches", async () => {
    await expect(
      resetAuthAccountThrottle(email, snapshot),
    ).resolves.toBe(true);
  });

  it("derives the protected account key", async () => {
    await resetAuthAccountThrottle(email, snapshot);

    expect(createKey).toHaveBeenCalledExactlyOnceWith(
      email,
    );
  });

  it("requires the complete counter snapshot", async () => {
    await resetAuthAccountThrottle(email, snapshot);

    expect(deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: {
        key,
        count: snapshot.count,
        expiresAt: snapshot.expiresAt,
        generation: snapshot.generation,
      },
    });
  });

  it("does not send the raw email to the database", async () => {
    await resetAuthAccountThrottle(email, snapshot);

    expect(
      JSON.stringify(deleteMany.mock.calls),
    ).not.toContain(email);
  });

  it("uses one atomic deletion operation", async () => {
    await resetAuthAccountThrottle(email, snapshot);

    expect(deleteMany).toHaveBeenCalledTimes(1);
  });

  it("returns false when no matching row is deleted", async () => {
    deleteMany.mockResolvedValue({ count: 0 });

    await expect(
      resetAuthAccountThrottle(email, snapshot),
    ).resolves.toBe(false);
  });

  it("passes a different snapshot without modification", async () => {
    const differentSnapshot = {
      count: 10,
      generation: "22222222-2222-4222-8222-222222222222",
      expiresAt: new Date("2026-12-15T13:00:00.000Z"),
    };

    await resetAuthAccountThrottle(
      email,
      differentSnapshot,
    );

    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        key,
        ...differentSnapshot,
      },
    });
  });

  it("propagates database failures", async () => {
    deleteMany.mockRejectedValue(
      new Error("DATABASE_FAILURE"),
    );

    await expect(
      resetAuthAccountThrottle(email, snapshot),
    ).rejects.toThrow("DATABASE_FAILURE");
  });

  it("does not access the database if key derivation fails", async () => {
    createKey.mockImplementation(() => {
      throw new Error("KEY_FAILURE");
    });

    await expect(
      resetAuthAccountThrottle(email, snapshot),
    ).rejects.toThrow("KEY_FAILURE");

    expect(deleteMany).not.toHaveBeenCalled();
  });
});
