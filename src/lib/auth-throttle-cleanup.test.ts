import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { executeRaw } = vi.hoisted(() => ({
  executeRaw: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/db", () => ({
  db: {
    $executeRaw: executeRaw,
  },
}));

import {
  AUTH_THROTTLE_CLEANUP_BATCH,
  cleanupExpiredAuthThrottles,
} from "./auth-throttle-cleanup";

function sqlText(): string {
  const strings = executeRaw.mock.calls[0][0] as string[];

  return strings.join("?").replace(/\s+/g, " ").trim();
}

describe("cleanupExpiredAuthThrottles", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    executeRaw.mockResolvedValue(0);
  });

  it("uses a bounded batch of 500 records", () => {
    expect(AUTH_THROTTLE_CLEANUP_BATCH).toBe(500);
  });

  it("returns zero when no records expire", async () => {
    await expect(cleanupExpiredAuthThrottles())
      .resolves.toBe(0);
  });

  it("returns the number of deleted records", async () => {
    executeRaw.mockResolvedValue(25);

    await expect(cleanupExpiredAuthThrottles())
      .resolves.toBe(25);
  });

  it("uses one atomic database operation", async () => {
    await cleanupExpiredAuthThrottles();

    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(sqlText()).toContain("WITH expired AS");
    expect(sqlText()).toContain(
      'DELETE FROM "AuthThrottle"',
    );
  });

  it("parameterizes the cleanup batch size", async () => {
    await cleanupExpiredAuthThrottles();

    expect(executeRaw.mock.calls[0].slice(1))
      .toEqual([500]);

    expect(sqlText()).toContain("LIMIT ?");
  });

  it("selects only expired counters", async () => {
    await cleanupExpiredAuthThrottles();

    expect(sqlText()).toContain(
      'WHERE "expiresAt" <= timezone',
    );
  });

  it("rechecks expiration before deletion", async () => {
    await cleanupExpiredAuthThrottles();

    expect(sqlText()).toContain(
      'AND throttle."expiresAt" <= timezone',
    );
  });

  it("skips records locked by concurrent operations", async () => {
    await cleanupExpiredAuthThrottles();

    expect(sqlText()).toContain(
      "FOR UPDATE SKIP LOCKED",
    );
  });

  it("processes oldest records first", async () => {
    await cleanupExpiredAuthThrottles();

    expect(sqlText()).toContain(
      'ORDER BY "expiresAt", "key"',
    );
  });

  it("uses a consistent database statement timestamp", async () => {
    await cleanupExpiredAuthThrottles();

    const sql = sqlText();

    expect(
      sql.match(/statement_timestamp\(\)/g),
    ).toHaveLength(2);

    expect(sql).not.toContain("clock_timestamp()");
  });

  it("deletes only selected records", async () => {
    await cleanupExpiredAuthThrottles();

    expect(sqlText()).toContain(
      'WHERE throttle."key" = expired."key"',
    );
  });

  it("propagates database failures", async () => {
    executeRaw.mockRejectedValue(
      new Error("DATABASE_FAILURE"),
    );

    await expect(cleanupExpiredAuthThrottles())
      .rejects.toThrow("DATABASE_FAILURE");
  });
});
