import { config } from "dotenv";

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { assertDatabaseOperation } from "../../prisma/database-environment-guard";
import type { AuditedStoreOperationRequest } from "./audit-log-core";
import { AuditedOperationError, AuditOutcomeError, isAuditId } from "./audit-log-policy";
import { deferred, waitUntil } from "./audit-log-test-fixture";

/**
 * The audit service against the DEV database with real commits. PERMANENT: AuditLog is append-only, so every
 * successful run leaves exactly six synthetic events that cannot be removed:
 *
 *   T9  success            1 × SUCCEEDED                     store s1
 *   T10 audit write fails  1 × FAILED AUDIT_WRITE_FAILED     store s2
 *   T11 operation fails    1 × FAILED INVALID_TRANSITION     store s3
 *   T12 no permission      1 × DENIED FORBIDDEN              store s1, user b
 *   T15 two at once        1 × SUCCEEDED + 1 × FAILED INVALID_TRANSITION  store s4
 *
 * They are marked by actorUserId "out2-synthetic-<runId>-a|b". The synthetic users, memberships and stores are
 * removed afterwards; the events stay. A run refuses to start when the synthetic events already present plus
 * six would exceed 60, and only one run at a time is possible (an advisory lock held for the whole run).
 *
 * The flag is not a permission: run only with the owner's explicit approval.
 *
 *   RUN_AUDIT_LOG_DEV_COMMIT_TESTS=1 AUDIT_LOG_DEV_COMMIT_CONFIRM=persist-6-synthetic-audit-rows \
 *     npx vitest run src/lib/audit-log-commit.database.test.ts
 */

const SYNTHETIC = "out2-synthetic-";
const EVENTS_PER_RUN = 6;
const MAX_SYNTHETIC_EVENTS = 60;
/** pg_advisory_xact_lock key of this suite: one commit-test run at a time. */
const RUN_LOCK = 2_026_121_702;

describe.runIf(
  process.env.RUN_AUDIT_LOG_DEV_COMMIT_TESTS === "1" &&
    process.env.AUDIT_LOG_DEV_COMMIT_CONFIRM === "persist-6-synthetic-audit-rows",
)("AuditLog service against the DEV database (permanent synthetic events)", () => {
  const run = `${SYNTHETIC}${randomUUID()}`;
  const userA = `${run}-a`; // platform ADMIN
  const userB = `${run}-b`; // no membership
  const stores = { s1: `${run}-s1`, s2: `${run}-s2`, s3: `${run}-s3`, s4: `${run}-s4` };

  let db: typeof import("./db").db;
  let execute: typeof import("./audit-log-core").executeAuditedStoreOperation;

  const releaseRunLock = deferred();
  let runLock: Promise<unknown> | undefined;
  let syntheticBefore = 0;
  let baseline: Record<string, number> = {};

  /**
   * Moves a DRAFT store to READY, with a conditional update; CONFLICT when it is no longer DRAFT. A store already
   * READY never reaches it: the audit service refuses that with INVALID_TRANSITION.
   */
  const draftToReady: AuditedStoreOperationRequest<"STORE_STATUS_CHANGE", number>["operation"] =
    async (tx, { store }) => {
      if (store.status !== "DRAFT") throw new AuditedOperationError("CONFLICT");

      const { count } = await tx.store.updateMany({
        where: { id: store.id, status: "DRAFT" },
        data: { status: "READY" },
      });

      if (count !== 1) throw new AuditedOperationError("CONFLICT");

      return count;
    };

  const toReady = (
    storeId: string,
    operation = draftToReady,
  ): AuditedStoreOperationRequest<"STORE_STATUS_CHANGE", number> => ({
    action: "STORE_STATUS_CHANGE",
    storeId,
    to: "READY",
    operation,
  });

  /** Business rows outside this suite's synthetic data, which must not change. */
  async function businessCounts() {
    const notSynthetic = { not: { startsWith: SYNTHETIC } };

    return {
      stores: await db.store.count({ where: { id: notSynthetic } }),
      users: await db.user.count({ where: { id: notSynthetic } }),
      platformMemberships: await db.platformMembership.count({ where: { userId: notSynthetic } }),
      storeMemberships: await db.storeMembership.count({ where: { userId: notSynthetic } }),
      products: await db.product.count(),
      orders: await db.order.count(),
      auditEvents: await db.auditLog.count({
        where: { OR: [{ actorUserId: null }, { actorUserId: notSynthetic }] },
      }),
    };
  }

  const syntheticEvents = () => db.auditLog.count({ where: { actorUserId: { startsWith: SYNTHETIC } } });

  const eventsOf = (storeId: string) => db.auditLog.findMany({
    where: { storeId, actorUserId: { startsWith: run } },
    orderBy: { outcome: "asc" },
  });

  const statusOf = async (storeId: string) =>
    (await db.store.findUniqueOrThrow({ where: { id: storeId }, select: { status: true } })).status;

  /** A transaction of another session waiting for a lock on AuditLog. */
  async function auditLogWaiter() {
    const [row] = await db.$queryRaw<{ pid: number; xactStart: string }[]>`
      SELECT a.pid, a.xact_start::text AS "xactStart"
      FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
      WHERE l.relation = '"AuditLog"'::regclass AND NOT l.granted
      LIMIT 1
    `;

    return row ?? null;
  }

  beforeAll(async () => {
    config({ path: ".env.local", quiet: true });
    config({ path: ".env", quiet: true });

    assertDatabaseOperation(process.env, "development");

    for (const id of [userA, userB, ...Object.values(stores)]) {
      expect(isAuditId(id)).toBe(true);
    }

    ({ db } = await import("./db"));
    ({ executeAuditedStoreOperation: execute } = await import("./audit-log-core"));

    // One run at a time: an advisory lock held by an open transaction until afterAll.
    const acquired = deferred<boolean>();

    runLock = db.$transaction(async (tx) => {
      const [{ locked }] = await tx.$queryRaw<{ locked: boolean }[]>`
        SELECT pg_try_advisory_xact_lock(${RUN_LOCK}) AS "locked"
      `;

      acquired.resolve(locked);
      if (locked) await releaseRunLock.promise;
    }, { timeout: 600000, maxWait: 10000 });
    runLock.catch(() => acquired.resolve(false));

    if (!(await acquired.promise)) throw new Error("AUDIT_COMMIT_TESTS_ALREADY_RUNNING");

    // Earlier runs, complete or not, count against the cap; nothing is written past it.
    syntheticBefore = await syntheticEvents();

    if (syntheticBefore + EVENTS_PER_RUN > MAX_SYNTHETIC_EVENTS) {
      throw new Error(`AUDIT_SYNTHETIC_CAP: ${syntheticBefore} + ${EVENTS_PER_RUN} > ${MAX_SYNTHETIC_EVENTS}`);
    }

    // Leftovers of an interrupted run: only synthetic stores and users (memberships cascade).
    await db.store.deleteMany({ where: { id: { startsWith: SYNTHETIC } } });
    await db.user.deleteMany({ where: { id: { startsWith: SYNTHETIC } } });

    baseline = await businessCounts();

    await db.user.createMany({
      data: [userA, userB].map((id) => ({
        id,
        name: "OUT-2 synthetic user",
        email: `${id}@example.invalid`,
      })),
    });
    await db.platformMembership.create({ data: { userId: userA, role: "ADMIN" } });
    await db.store.createMany({
      data: Object.values(stores).map((id) => ({ id, slug: id, name: "OUT-2 synthetic store" })),
    });
  }, 60000);

  afterAll(async () => {
    if (!db) return;

    try {
      if (runLock) {
        await db.store.deleteMany({ where: { id: { in: Object.values(stores) } } });
        await db.user.deleteMany({ where: { id: { in: [userA, userB] } } });

        const events = await db.auditLog.findMany({
          where: { actorUserId: { startsWith: run } },
          select: { id: true, operationId: true, outcome: true, reasonCode: true, storeId: true },
          orderBy: { createdAt: "asc" },
        });

        // The exact list of the permanent events this run left behind.
        console.info("[audit] synthetic events left in DEV", JSON.stringify(events));
      }
    } finally {
      releaseRunLock.resolve();
      await runLock?.catch(() => {});
      await db.$disconnect();
    }
  }, 60000);

  it("T9 commits the change and its SUCCEEDED event together", async () => {
    await expect(execute(db, userA, toReady(stores.s1))).resolves.toBe(1);

    expect(await statusOf(stores.s1)).toBe("READY");
    expect(await eventsOf(stores.s1)).toEqual([expect.objectContaining({
      outcome: "SUCCEEDED",
      reasonCode: null,
      action: "STORE_STATUS_CHANGE",
      actorType: "USER",
      actorScope: "PLATFORM",
      actorUserId: userA,
      actorRole: "ADMIN",
      entityType: "STORE",
      entityId: stores.s1,
      safeMetadata: { from: "DRAFT", to: "READY" },
    })]);
  });

  it("T10 rolls the change back when its SUCCEEDED event cannot be written, then records the failure", async () => {
    const lockHeld = deferred();
    const releaseLock = deferred();

    // Another session holds AuditLog in SHARE mode: inserts wait, reads do not.
    const holder = db.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE "AuditLog" IN SHARE MODE`;
      lockHeld.resolve();
      await releaseLock.promise;
    }, { timeout: 120000, maxWait: 10000 });

    let outcome: Promise<unknown> | undefined;

    try {
      await lockHeld.promise;

      outcome = execute(db, userA, toReady(stores.s2)).then(
        () => {
          throw new Error("T10 must not succeed");
        },
        (error: unknown) => error,
      );

      // 1. The service's SUCCEEDED insert waits on the lock, inside the business transaction.
      const first = await waitUntil("the SUCCEEDED insert to wait on AuditLog", auditLogWaiter);

      // 2. Its lock_timeout ends that transaction; the failure event then waits in a new one.
      await waitUntil("the failure event to wait in a new transaction", async () => {
        const waiter = await auditLogWaiter();
        return waiter && waiter.xactStart !== first.xactStart ? waiter : null;
      });

      // 3. While the failure event still waits, the business change is already undone.
      expect(await statusOf(stores.s2)).toBe("DRAFT");
      expect(await eventsOf(stores.s2)).toEqual([]);
    } finally {
      releaseLock.resolve();
      await holder.catch(() => {});
    }

    const error = await outcome;

    expect(error).not.toBeInstanceOf(AuditedOperationError);
    expect(error).not.toBeInstanceOf(AuditOutcomeError);
    expect(await statusOf(stores.s2)).toBe("DRAFT");
    expect(await eventsOf(stores.s2)).toEqual([expect.objectContaining({
      outcome: "FAILED",
      reasonCode: "AUDIT_WRITE_FAILED",
      actorRole: "ADMIN",
      safeMetadata: { to: "READY" },
    })]);
  }, 60000);

  it("T11 rolls a business change back when the operation fails after it", async () => {
    const refusal = new AuditedOperationError("INVALID_TRANSITION");

    await expect(execute(db, userA, toReady(stores.s3, async (tx, context) => {
      await draftToReady(tx, context);
      throw refusal;
    }))).rejects.toBe(refusal);

    expect(await statusOf(stores.s3)).toBe("DRAFT");
    expect(await eventsOf(stores.s3)).toEqual([expect.objectContaining({
      outcome: "FAILED",
      reasonCode: "INVALID_TRANSITION",
    })]);
  });

  it("T12 records DENIED for a signed-in user without permission and changes nothing", async () => {
    let ran = false;

    await expect(execute(db, userB, toReady(stores.s1, async () => {
      ran = true;
      return 0;
    }))).rejects.toMatchObject({ code: "FORBIDDEN" });

    expect(ran).toBe(false);
    expect(await statusOf(stores.s1)).toBe("READY");

    const denied = await db.auditLog.findMany({ where: { actorUserId: userB } });

    expect(denied).toEqual([expect.objectContaining({
      outcome: "DENIED",
      reasonCode: "FORBIDDEN",
      actorScope: "PLATFORM",
      actorRole: null,
      storeId: stores.s1,
      safeMetadata: { to: "READY" },
    })]);
  });

  it("T15 lets exactly one of two concurrent operations on a store succeed; the second finds it READY", async () => {
    const results = await Promise.allSettled([
      execute(db, userA, toReady(stores.s4)),
      execute(db, userA, toReady(stores.s4)),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toEqual([
      expect.objectContaining({ reason: expect.objectContaining({ code: "INVALID_TRANSITION" }) }),
    ]);
    expect(await statusOf(stores.s4)).toBe("READY");

    const events = await eventsOf(stores.s4);

    expect(events.map((row) => [row.outcome, row.reasonCode]).sort()).toEqual([
      ["FAILED", "INVALID_TRANSITION"],
      ["SUCCEEDED", null],
    ]);
    expect(new Set(events.map((row) => row.operationId)).size).toBe(2);
  }, 30000);

  it("leaves exactly six synthetic events and no other change", async () => {
    expect(await syntheticEvents()).toBe(syntheticBefore + EVENTS_PER_RUN);
    expect(await db.auditLog.count({ where: { actorUserId: { startsWith: run } } })).toBe(EVENTS_PER_RUN);
    expect(await businessCounts()).toEqual(baseline);
  });
});
