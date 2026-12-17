import { config } from "dotenv";

import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import {
  assertDatabaseOperation,
} from "../../prisma/database-environment-guard";

/**
 * Store lifecycle and kind defaults against the DEV database (OUT-1):
 * a new store is a DRAFT and a DEMO unless set otherwise, both through
 * Prisma and through plain SQL (the database default, not the client).
 * Synthetic stores only; every one is removed afterwards.
 *
 *   RUN_STORE_STATUS_DEV_TESTS=1 npx vitest run src/lib/store-status-kind.database.test.ts
 */
describe.runIf(
  process.env.RUN_STORE_STATUS_DEV_TESTS === "1",
)("Store status and kind DEV database defaults", () => {
  const prefix = `out1-synthetic-${randomUUID()}`;
  const slugs = [`${prefix}-client`, `${prefix}-sql`];

  let db: typeof import("./db").db;

  beforeAll(async () => {
    config({ path: ".env.local", quiet: true });
    config({ path: ".env", quiet: true });

    assertDatabaseOperation(process.env, "development");

    ({ db } = await import("./db"));

    expect(await db.store.count({
      where: { slug: { in: slugs } },
    })).toBe(0);
  }, 30000);

  afterAll(async () => {
    if (!db) return;

    try {
      await db.store.deleteMany({ where: { slug: { in: slugs } } });

      expect(await db.store.count({
        where: { slug: { startsWith: prefix } },
      })).toBe(0);
    } finally {
      await db.$disconnect();
    }
  }, 30000);

  it("gives a store created without them DRAFT and DEMO", async () => {
    const store = await db.store.create({
      data: { slug: slugs[0], name: "OUT-1 synthetic store" },
      select: { status: true, kind: true },
    });

    expect(store).toEqual({ status: "DRAFT", kind: "DEMO" });
  });

  it("applies the same defaults in the database itself", async () => {
    await db.$executeRaw`
      INSERT INTO "Store" ("id", "slug", "name", "updatedAt")
      VALUES (${randomUUID()}, ${slugs[1]}, 'OUT-1 synthetic store', now())
    `;

    expect(await db.store.findUniqueOrThrow({
      where: { slug: slugs[1] },
      select: { status: true, kind: true },
    })).toEqual({ status: "DRAFT", kind: "DEMO" });
  });

  it("rejects values outside the approved enums", async () => {
    await expect(db.$executeRaw`
      UPDATE "Store" SET "status" = 'LIVE'::"StoreStatus" WHERE "slug" = ${slugs[1]}
    `).rejects.toThrow();

    await expect(db.$executeRaw`
      UPDATE "Store" SET "kind" = 'PARTNER'::"StoreKind" WHERE "slug" = ${slugs[1]}
    `).rejects.toThrow();

    await expect(db.$executeRaw`
      UPDATE "Store" SET "status" = NULL WHERE "slug" = ${slugs[1]}
    `).rejects.toThrow();
  });
});
