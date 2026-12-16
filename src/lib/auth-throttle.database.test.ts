import { config } from "dotenv";

import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  assertDatabaseOperation,
} from "../../prisma/database-environment-guard";

vi.mock("server-only", () => ({}));

describe.runIf(
  process.env.RUN_AUTH_THROTTLE_DEV_TESTS === "1",
)("AuthThrottle DEV database acceptance", () => {
  const prefix = `throttle-test-${randomUUID()}`;
  const email = `${prefix}@example.invalid`;
  const otherEmail = `${prefix}-other@example.invalid`;

  let db: typeof import("./db").db;
  let consume: typeof import("./auth-throttle").consumeAuthAccountAttempt;
  let reset: typeof import("./auth-throttle-reset").resetAuthAccountThrottle;
  let keys: string[] = [];

  beforeAll(async () => {
    config({ path: ".env.local", quiet: true });
    config({ path: ".env", quiet: true });

    assertDatabaseOperation(process.env, "development");

    if (
      !process.env.BETTER_AUTH_SECRET ||
      Buffer.byteLength(
        process.env.BETTER_AUTH_SECRET,
        "utf8",
      ) < 32
    ) {
      throw new Error("AUTH_THROTTLE_TEST_SECRET_NOT_CONFIGURED");
    }

    console.log("PASS: DEV environment and secret verified");

    const { createAuthThrottleKey } =
      await import("./auth-throttle-key");

    keys = [
      createAuthThrottleKey(email),
      createAuthThrottleKey(otherEmail),
    ];

    ({ db } = await import("./db"));

    const service = await import("./auth-throttle");
    consume = service.consumeAuthAccountAttempt;

    ({ resetAuthAccountThrottle: reset } =
      await import("./auth-throttle-reset"));

    expect(await db.authThrottle.count({
      where: { key: { in: keys } },
    })).toBe(0);
  }, 30000);

  afterAll(async () => {
    if (db && keys.length === 2) {
      try {
        await db.authThrottle.deleteMany({
          where: { key: { in: keys } },
        });

        expect(await db.authThrottle.count({
          where: { key: { in: keys } },
        })).toBe(0);

        console.log("PASS: Synthetic test records removed");
      } finally {
        await db.$disconnect();
      }
    }
  }, 30000);

  it("enforces the exact limit under concurrency", async () => {
    const results = await Promise.all(
      Array.from({ length: 50 }, () => consume(email)),
    );

    expect(results.filter(r => r.allowed)).toHaveLength(10);
    expect(results.filter(r => !r.allowed)).toHaveLength(40);

    const row = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[0] },
    });

    expect(row.count).toBe(10);

    const snapshots = results.flatMap(result =>
      result.allowed ? [result.snapshot] : [],
    );

    expect(
      snapshots.map(snapshot => snapshot.count)
        .sort((a, b) => a - b),
    ).toEqual(
      Array.from({ length: 10 }, (_, index) => index + 1),
    );

    expect(new Set(
      snapshots.map(snapshot => snapshot.generation),
    )).toEqual(new Set([row.generation]));

    for (const snapshot of snapshots) {
      expect(snapshot.expiresAt).toEqual(row.expiresAt);
    }

    console.log("PASS: 10 allowed, 40 denied");
    console.log("PASS: Atomic snapshots and shared generation");
  }, 60000);

  it("does not extend an exhausted window", async () => {
    const before = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[0] },
    });

    expect(await consume(email)).toEqual({ allowed: false });

    const after = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[0] },
    });

    expect(after.count).toBe(before.count);
    expect(after.expiresAt).toEqual(before.expiresAt);
    expect(after.generation).toBe(before.generation);
  }, 30000);

  it("shares the counter across email case variants", async () => {
    expect(await consume(email.toUpperCase()))
      .toEqual({ allowed: false });
  }, 30000);

  it("isolates different accounts", async () => {
    const result = await consume(otherEmail);

    expect(result.allowed).toBe(true);

    if (!result.allowed) {
      throw new Error("EXPECTED_ALLOWED_ATTEMPT");
    }

    const row = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[1] },
    });

    expect(row.count).toBe(1);

    expect(result.snapshot).toEqual({
      count: row.count,
      expiresAt: row.expiresAt,
      generation: row.generation,
    });
  }, 30000);

  it("resets an expired counter under concurrency", async () => {
    const previous = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[0] },
    });

    await db.authThrottle.update({
      where: { key: keys[0] },
      data: { expiresAt: new Date(0) },
    });

    const results = await Promise.all(
      Array.from({ length: 20 }, () => consume(email)),
    );

    expect(results.filter(r => r.allowed)).toHaveLength(10);
    expect(results.filter(r => !r.allowed)).toHaveLength(10);

    const row = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[0] },
    });

    expect(row.count).toBe(10);
    expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(row.generation).not.toBe(previous.generation);

    const snapshots = results.flatMap(result =>
      result.allowed ? [result.snapshot] : [],
    );

    expect(new Set(
      snapshots.map(snapshot => snapshot.generation),
    )).toEqual(new Set([row.generation]));
  }, 60000);

  it("preserves later attempts when an old snapshot is reset", async () => {
    const first = await consume(otherEmail);
    const second = await consume(otherEmail);

    if (!first.allowed || !second.allowed) {
      throw new Error("EXPECTED_ALLOWED_ATTEMPTS");
    }

    expect(second.snapshot.generation)
      .toBe(first.snapshot.generation);

    expect(await reset(otherEmail, first.snapshot))
      .toBe(false);

    const row = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[1] },
    });

    expect(row.count).toBe(second.snapshot.count);
    expect(row.generation).toBe(second.snapshot.generation);
  }, 30000);

  it("allows exactly one concurrent reset of a current snapshot", async () => {
    const result = await consume(otherEmail);

    if (!result.allowed) {
      throw new Error("EXPECTED_ALLOWED_ATTEMPT");
    }

    const resets = await Promise.all(
      Array.from(
        { length: 20 },
        () => reset(otherEmail, result.snapshot),
      ),
    );

    expect(resets.filter(Boolean)).toHaveLength(1);

    expect(await db.authThrottle.findUnique({
      where: { key: keys[1] },
    })).toBeNull();
  }, 60000);

  it("rejects an old generation even with matching count and expiration", async () => {
    const first = await consume(otherEmail);

    if (!first.allowed) {
      throw new Error("EXPECTED_ALLOWED_ATTEMPT");
    }

    expect(await reset(otherEmail, first.snapshot)).toBe(true);

    const second = await consume(otherEmail);

    if (!second.allowed) {
      throw new Error("EXPECTED_ALLOWED_ATTEMPT");
    }

    expect(second.snapshot.generation)
      .not.toBe(first.snapshot.generation);

    await db.authThrottle.update({
      where: { key: keys[1] },
      data: {
        count: first.snapshot.count,
        expiresAt: first.snapshot.expiresAt,
      },
    });

    expect(await reset(otherEmail, first.snapshot))
      .toBe(false);

    const row = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[1] },
    });

    expect(row.count).toBe(first.snapshot.count);
    expect(row.expiresAt).toEqual(first.snapshot.expiresAt);
    expect(row.generation).toBe(second.snapshot.generation);
  }, 30000);

  it("does not reset another account using a valid foreign snapshot", async () => {
    const row = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[1] },
    });

    const before = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[0] },
    });

    expect(await reset(email, {
      count: row.count,
      expiresAt: row.expiresAt,
      generation: row.generation,
    })).toBe(false);

    const after = await db.authThrottle.findUniqueOrThrow({
      where: { key: keys[0] },
    });

    expect(after).toEqual(before);
  }, 30000);
});
