import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { queryRaw, createKey } = vi.hoisted(() => ({
  queryRaw: vi.fn(),
  createKey: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/db", () => ({
  db: { $queryRaw: queryRaw },
}));

vi.mock("./auth-throttle-key", () => ({
  createAuthThrottleKey: createKey,
}));

import {
  AUTH_ACCOUNT_THROTTLE,
  consumeAuthAccountAttempt,
} from "./auth-throttle";

const email = "customer@example.invalid";
const key = "a".repeat(64);
const generation = "11111111-1111-4111-8111-111111111111";
const expiresAt = new Date("2026-12-15T12:00:00.000Z");

const firstSnapshot = {
  count: 1,
  expiresAt,
  generation,
};

const lastSnapshot = {
  ...firstSnapshot,
  count: 10,
};

describe("consumeAuthAccountAttempt", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    createKey.mockReturnValue(key);
  });

  it("uses the configured attempt limit", () => {
    expect(AUTH_ACCOUNT_THROTTLE.maxAttempts).toBe(10);
  });

  it("uses a fifteen-minute window", () => {
    expect(AUTH_ACCOUNT_THROTTLE.windowSeconds).toBe(900);
  });

  it("allows the first attempt", async () => {
    queryRaw.mockResolvedValue([firstSnapshot]);

    await expect(consumeAuthAccountAttempt(email))
      .resolves.toEqual({
        allowed: true,
        snapshot: firstSnapshot,
      });
  });

  it("allows the last permitted attempt", async () => {
    queryRaw.mockResolvedValue([lastSnapshot]);

    await expect(consumeAuthAccountAttempt(email))
      .resolves.toEqual({
        allowed: true,
        snapshot: lastSnapshot,
      });
  });

  it("rejects an exhausted counter", async () => {
    queryRaw.mockResolvedValue([]);

    await expect(consumeAuthAccountAttempt(email))
      .resolves.toEqual({ allowed: false });
  });

  it("derives the protected account key", async () => {
    queryRaw.mockResolvedValue([firstSnapshot]);

    await consumeAuthAccountAttempt(email);

    expect(createKey).toHaveBeenCalledExactlyOnceWith(email);
  });

  it("passes protected identity and control parameters to PostgreSQL", async () => {
    queryRaw.mockResolvedValue([firstSnapshot]);

    await consumeAuthAccountAttempt(email);

    const parameters = queryRaw.mock.calls[0].slice(1);

    expect(parameters).toContain(key);
    expect(parameters).not.toContain(email);
    expect(parameters).toContain(900);
    expect(parameters).toContain(10);
  });

  it("uses a single database operation", async () => {
    queryRaw.mockResolvedValue([firstSnapshot]);

    await consumeAuthAccountAttempt(email);

    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it("passes a valid UUID as a SQL parameter", async () => {
    queryRaw.mockResolvedValue([firstSnapshot]);

    await consumeAuthAccountAttempt(email);

    const parameters = queryRaw.mock.calls[0].slice(1);

    const uuidParameters = parameters.filter(
      value =>
        typeof value === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value),
    );

    expect(uuidParameters).toHaveLength(1);
  });

  it("generates independent UUID candidates for each attempt", async () => {
    queryRaw.mockResolvedValue([firstSnapshot]);

    await consumeAuthAccountAttempt(email);
    await consumeAuthAccountAttempt(email);

    const getUuid = (parameters: unknown[]) =>
      parameters.find(
        value =>
          typeof value === "string" &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value),
      );

    const first = getUuid(queryRaw.mock.calls[0].slice(1));
    const second = getUuid(queryRaw.mock.calls[1].slice(1));

    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(first).not.toBe(second);
  });

  it("returns the database snapshot rather than the UUID candidate", async () => {
    queryRaw.mockResolvedValue([lastSnapshot]);

    const result = await consumeAuthAccountAttempt(email);

    expect(result).toEqual({
      allowed: true,
      snapshot: lastSnapshot,
    });
  });

  it("propagates database failures", async () => {
    queryRaw.mockRejectedValue(new Error("DATABASE_FAILURE"));

    await expect(consumeAuthAccountAttempt(email))
      .rejects.toThrow("DATABASE_FAILURE");
  });

  it("does not query the database if key creation fails", async () => {
    createKey.mockImplementation(() => {
      throw new Error("INVALID_AUTH_THROTTLE_EMAIL");
    });

    await expect(consumeAuthAccountAttempt(email))
      .rejects.toThrow("INVALID_AUTH_THROTTLE_EMAIL");

    expect(queryRaw).not.toHaveBeenCalled();
  });
});
