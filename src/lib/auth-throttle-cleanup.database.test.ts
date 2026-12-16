import { config } from "dotenv";

import {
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
  process.env.RUN_AUTH_CLEANUP_DEV_TESTS === "1",
)("AuthThrottle isolated cleanup acceptance", () => {
  it("cleans expired counters in an isolated transaction", async () => {
    config({ path: ".env.local", quiet: true });
    config({ path: ".env", quiet: true });

    assertDatabaseOperation(process.env, "development");

    console.log("PASS: DEV database verified");

    const { db } = await import("./db");

    const { cleanupExpiredAuthThrottles } =
      await import("./auth-throttle-cleanup");

    const rollback = new Error(
      "EXPECTED_CLEANUP_TEST_ROLLBACK",
    );

    let completed = false;

    try {
      await expect(
        db.$transaction(async (tx) => {
          await tx.$executeRaw`
            CREATE TEMP TABLE "AuthThrottle" (
              "key" TEXT PRIMARY KEY,
              "count" INTEGER NOT NULL CHECK ("count" > 0),
              "expiresAt" TIMESTAMP(3) NOT NULL,
              "generation" UUID NOT NULL DEFAULT gen_random_uuid()
            ) ON COMMIT DROP
          `;

          await tx.$executeRaw`
            SET LOCAL search_path TO pg_temp, pg_catalog
          `;

          const isolation = await tx.$queryRaw<
            { isolated: boolean }[]
          >`
            SELECT
              to_regclass('"AuthThrottle"')::oid =
              to_regclass('pg_temp."AuthThrottle"')::oid
              AND pg_my_temp_schema() <> 0
              AS isolated
          `;

          expect(isolation).toEqual([
            { isolated: true },
          ]);

          console.log("PASS: Temporary table isolation verified");

          expect(
            await cleanupExpiredAuthThrottles(tx),
          ).toBe(0);

          console.log("PASS: Empty table returns zero");

          await tx.$executeRaw`
            INSERT INTO pg_temp."AuthThrottle"
              ("key", "count", "expiresAt")
            SELECT
              'expired-' || n,
              1,
              timezone('UTC', statement_timestamp())
                - interval '1 hour'
            FROM generate_series(1, 501) AS n
          `;

          await tx.$executeRaw`
            INSERT INTO pg_temp."AuthThrottle"
              ("key", "count", "expiresAt")
            VALUES (
              'active-counter',
              7,
              timezone('UTC', statement_timestamp())
                + interval '1 hour'
            )
          `;

          expect(
            await cleanupExpiredAuthThrottles(tx),
          ).toBe(500);

          console.log("PASS: Batch limit enforced");

          const remaining = await tx.$queryRaw<
            { total: number }[]
          >`
            SELECT count(*)::int AS total
            FROM pg_temp."AuthThrottle"
          `;

          expect(remaining).toEqual([{ total: 2 }]);

          console.log("PASS: Exactly two records remain");

          expect(
            await cleanupExpiredAuthThrottles(tx),
          ).toBe(1);

          console.log("PASS: Remaining expired record removed");

          const active = await tx.$queryRaw<
            { key: string; count: number }[]
          >`
            SELECT "key", "count"
            FROM pg_temp."AuthThrottle"
          `;

          expect(active).toEqual([
            { key: "active-counter", count: 7 },
          ]);

          console.log("PASS: Active counter preserved");

          expect(
            await cleanupExpiredAuthThrottles(tx),
          ).toBe(0);

          console.log("PASS: Repeated cleanup is safe");

          completed = true;

          throw rollback;
        }, {
          maxWait: 10000,
          timeout: 30000,
        }),
      ).rejects.toThrow(
        "EXPECTED_CLEANUP_TEST_ROLLBACK",
      );

      expect(completed).toBe(true);

      console.log("PASS: Transaction rolled back");
    } finally {
      await db.$disconnect();
    }
  }, 60000);
});
