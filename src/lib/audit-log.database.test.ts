import { config } from "dotenv";

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Prisma } from "@/generated/prisma/client";
import { assertDatabaseOperation } from "../../prisma/database-environment-guard";
import {
  executeAuditedStoreOperation,
  isOperationIdConflict,
  type AuditDatabase,
  type AuditedStoreOperationRequest,
} from "./audit-log-core";
import { AUDIT_ACTIONS, safeMetadataByteLength } from "./audit-log-policy";
import { deferred, Rollback, waitUntil } from "./audit-log-test-fixture";

/**
 * AuditLog in the DEV database, leaving nothing behind: every write happens in a transaction that is rolled
 * back. Covers the CHECK constraints (and their NULL semantics), the triggers, the unique operationId and how
 * Prisma reports its violation, the size measure shared with TypeScript, PostgreSQL atomicity, the audit service's
 * check of the store's end state and the configuration in pg_constraint and pg_trigger.
 * Requires the migration 20261217084517_audit_log in DEV.
 *
 *   RUN_AUDIT_LOG_DEV_TESTS=1 npx vitest run src/lib/audit-log.database.test.ts
 */

type Event = {
  operationId: string;
  action: string;
  outcome: string;
  reasonCode: string | null;
  actorType: string;
  actorScope: string;
  actorUserId: string | null;
  actorRole: string | null;
  actorSellerId: string | null;
  storeId: string | null;
  entityType: string;
  entityId: string;
  safeMetadata: unknown;
};

const CHECKS = [
  "AuditLog_actor_role_check",
  "AuditLog_actor_scope_check",
  "AuditLog_actor_system_check",
  "AuditLog_actor_user_check",
  "AuditLog_entity_store_check",
  "AuditLog_ids_format_check",
  "AuditLog_metadata_shape_check",
  "AuditLog_metadata_store_kind_check",
  "AuditLog_metadata_store_status_check",
  "AuditLog_reason_code_check",
  "AuditLog_reason_outcome_check",
  "AuditLog_reason_presence_check",
  "AuditLog_tenant_seller_check",
  "AuditLog_tenant_store_check",
];

describe.runIf(
  process.env.RUN_AUDIT_LOG_DEV_TESTS === "1",
)("AuditLog DEV database constraints (rolled back)", () => {
  const prefix = `out2-rollback-${randomUUID()}`;
  const user = `${prefix}-u`;
  const store = `${prefix}-s`;

  let db: typeof import("./db").db;

  function event(overrides: Partial<Event> = {}): Event {
    return {
      operationId: randomUUID(),
      action: "STORE_STATUS_CHANGE",
      outcome: "SUCCEEDED",
      reasonCode: null,
      actorType: "USER",
      actorScope: "PLATFORM",
      actorUserId: user,
      actorRole: "ADMIN",
      actorSellerId: null,
      storeId: store,
      entityType: "STORE",
      entityId: store,
      safeMetadata: { from: "DRAFT", to: "READY" },
      ...overrides,
    };
  }

  const denied = (overrides: Partial<Event> = {}) => event({
    outcome: "DENIED",
    reasonCode: "FORBIDDEN",
    actorRole: null,
    safeMetadata: { to: "READY" },
    ...overrides,
  });

  type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

  /** A plain SQL insert, so that the database, not Prisma's client validation, judges the row. */
  function insert(tx: Tx, e: Event) {
    const metadata = e.safeMetadata === null ? null : JSON.stringify(e.safeMetadata);

    return tx.$executeRaw`
      INSERT INTO "AuditLog" (
        "id", "operationId", "action", "outcome", "reasonCode", "actorType", "actorScope", "actorUserId",
        "actorRole", "actorSellerId", "storeId", "entityType", "entityId", "safeMetadata", "createdAt"
      ) VALUES (
        ${randomUUID()}, ${e.operationId}::uuid, ${e.action}::"AuditAction", ${e.outcome}::"AuditOutcome",
        ${e.reasonCode}, ${e.actorType}::"AuditActorType", ${e.actorScope}::"AuditActorScope", ${e.actorUserId},
        ${e.actorRole}, ${e.actorSellerId}, ${e.storeId}, ${e.entityType}::"AuditEntityType", ${e.entityId},
        ${metadata}::jsonb, ${new Date("1999-01-01T00:00:00Z")}
      )
    `;
  }

  async function rolledBack(body: (tx: Tx) => Promise<void>) {
    await expect(db.$transaction(async (tx) => {
      await body(tx);
      throw new Rollback();
    }, { timeout: 30000 })).rejects.toBeInstanceOf(Rollback);
  }

  async function expectRejected(row: Event, constraint: string | RegExp) {
    await expect(db.$transaction(async (tx) => {
      await insert(tx, row);
      throw new Rollback();
    })).rejects.toThrow(constraint);
  }

  beforeAll(async () => {
    config({ path: ".env.local", quiet: true });
    config({ path: ".env", quiet: true });

    assertDatabaseOperation(process.env, "development");

    ({ db } = await import("./db"));
  }, 30000);

  afterAll(async () => {
    if (!db) return;

    try {
      expect(await db.auditLog.count({ where: { actorUserId: { startsWith: prefix } } })).toBe(0);
      expect(await db.store.count({ where: { id: { startsWith: prefix } } })).toBe(0);
      expect(await db.user.count({ where: { id: { startsWith: prefix } } })).toBe(0);
    } finally {
      await db.$disconnect();
    }
  }, 30000);

  describe("configuration", () => {
    it("has every CHECK constraint, validated", async () => {
      const rows = await db.$queryRaw<{ name: string; validated: boolean }[]>`
        SELECT conname AS "name", convalidated AS "validated" FROM pg_constraint
        WHERE conrelid = '"AuditLog"'::regclass AND contype = 'c' ORDER BY conname
      `;

      expect(rows).toEqual(CHECKS.map((name) => ({ name, validated: true })));
    });

    it("has the three enabled triggers on the right events", async () => {
      const rows = await db.$queryRaw<{ name: string; enabled: string; type: number; fn: string }[]>`
        SELECT t.tgname AS "name", t.tgenabled AS "enabled", t.tgtype::int AS "type", p.proname AS "fn"
        FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
        WHERE t.tgrelid = '"AuditLog"'::regclass AND NOT t.tgisinternal ORDER BY t.tgname
      `;

      // tgtype: ROW 1, BEFORE 2, INSERT 4, DELETE 8, UPDATE 16, TRUNCATE 32.
      expect(rows).toEqual([
        { name: "audit_log_no_truncate", enabled: "O", type: 2 | 32, fn: "audit_log_append_only" },
        { name: "audit_log_no_update_delete", enabled: "O", type: 1 | 2 | 8 | 16, fn: "audit_log_append_only" },
        { name: "audit_log_set_created_at", enabled: "O", type: 1 | 2 | 4, fn: "audit_log_set_created_at" },
      ]);
    });

    it("has the primary key, the unique operationId and the two secondary indexes, and no foreign key", async () => {
      const indexes = await db.$queryRaw<{ name: string }[]>`
        SELECT indexname AS "name" FROM pg_indexes WHERE tablename = 'AuditLog' ORDER BY indexname
      `;
      const foreignKeys = await db.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS "n" FROM pg_constraint
        WHERE contype = 'f' AND (conrelid = '"AuditLog"'::regclass OR confrelid = '"AuditLog"'::regclass)
      `;

      expect(indexes.map((row) => row.name)).toEqual([
        "AuditLog_entityType_entityId_createdAt_idx",
        "AuditLog_operationId_key",
        "AuditLog_pkey",
        "AuditLog_storeId_createdAt_idx",
      ]);
      expect(foreignKeys).toEqual([{ n: 0 }]);
    });
  });

  describe("valid events", () => {
    it("accepts a success, a denial without a role and a failure, and sets the database time", async () => {
      await rolledBack(async (tx) => {
        const success = event();

        await insert(tx, success);
        await insert(tx, denied());
        await insert(tx, event({
          action: "STORE_KIND_CHANGE",
          outcome: "FAILED",
          reasonCode: "CONFLICT",
          actorScope: "STORE",
          actorRole: "OWNER",
          safeMetadata: { from: "DEMO", to: "COMMERCIAL" },
        }));

        const [row] = await tx.$queryRaw<{ recent: boolean }[]>`
          SELECT "createdAt" > now() - interval '1 minute' AS "recent"
          FROM "AuditLog" WHERE "operationId" = ${success.operationId}::uuid
        `;

        expect(row.recent).toBe(true);
      });
    });
  });

  describe("CHECK constraints, including NULL", () => {
    it.each([
      ["USER without a user", event({ actorUserId: null }), "AuditLog_actor_user_check"],
      ["SYSTEM naming a user", event({ actorType: "SYSTEM", actorScope: "SYSTEM", actorRole: null }), "AuditLog_actor_user_check"],
      ["SYSTEM in a user scope", denied({ actorType: "SYSTEM", actorUserId: null, outcome: "FAILED" }), "AuditLog_actor_scope_check"],
      ["SYSTEM with a role", denied({ actorType: "SYSTEM", actorScope: "SYSTEM", actorUserId: null, actorRole: "ADMIN" }), "AuditLog_actor_role_check"],
      ["SYSTEM with a seller", denied({ actorType: "SYSTEM", actorScope: "SYSTEM", actorUserId: null, actorSellerId: "x1" }), "AuditLog_actor_system_check"],
      ["a store role on the platform", event({ actorRole: "MANAGER" }), "AuditLog_actor_role_check"],
      ["a platform role in a store", event({ actorScope: "STORE", actorRole: "ADMIN" }), "AuditLog_actor_role_check"],
      ["a success without a role", event({ actorRole: null }), "AuditLog_actor_role_check"],
      ["SELLER without a seller", denied({ actorScope: "SELLER", actorRole: "STAFF" }), "AuditLog_tenant_seller_check"],
      ["a seller outside SELLER", denied({ actorScope: "STORE", actorRole: "STAFF", actorSellerId: "x1" }), "AuditLog_tenant_seller_check"],
      ["a STORE event without a store", denied({ storeId: null }), /AuditLog_(entity_store|tenant_store)_check/],
      ["a STORE event about another store", denied({ entityId: `${store}-other` }), "AuditLog_entity_store_check"],
      ["a success with a reason", event({ reasonCode: "CONFLICT" }), "AuditLog_reason_presence_check"],
      ["a success with FORBIDDEN", event({ reasonCode: "FORBIDDEN" }), "AuditLog_reason_outcome_check"],
      ["a failure without a reason (SQL NULL)", denied({ outcome: "FAILED", reasonCode: null }), "AuditLog_reason_presence_check"],
      ["a denial without a reason (SQL NULL)", denied({ reasonCode: null }), "AuditLog_reason_outcome_check"],
      ["a denial with a failure reason", denied({ reasonCode: "INTERNAL_ERROR" }), "AuditLog_reason_outcome_check"],
      ["a failure with FORBIDDEN", denied({ outcome: "FAILED" }), "AuditLog_reason_outcome_check"],
      ["an unknown reason", denied({ outcome: "FAILED", reasonCode: "UNKNOWN_REASON" }), "AuditLog_reason_code_check"],
      ["a free-text reason", denied({ outcome: "FAILED", reasonCode: "bad code" }), "AuditLog_reason_code_check"],
      ["a lower-case reason", denied({ reasonCode: "forbidden" }), "AuditLog_reason_code_check"],
      ["an empty reason", denied({ outcome: "FAILED", reasonCode: "" }), "AuditLog_reason_code_check"],
      ["a free-text id", denied({ actorUserId: "a b@c.ch" }), "AuditLog_ids_format_check"],
      ["an empty id", denied({ actorUserId: "" }), "AuditLog_ids_format_check"],
      ["no metadata", denied({ safeMetadata: null }), "AuditLog_metadata_store_status_check"],
      ["an array", denied({ safeMetadata: ["READY"] }), "AuditLog_metadata_shape_check"],
      ["an additional key", denied({ safeMetadata: { to: "READY", note: "x" } }), "AuditLog_metadata_store_status_check"],
      ["an unknown value", denied({ safeMetadata: { to: "LIVE" } }), "AuditLog_metadata_store_status_check"],
      ["a kind in a status change", denied({ safeMetadata: { to: "DEMO" } }), "AuditLog_metadata_store_status_check"],
      ["a status in a kind change", denied({ action: "STORE_KIND_CHANGE" }), "AuditLog_metadata_store_kind_check"],
      ["a number", denied({ safeMetadata: { to: 1 } }), "AuditLog_metadata_store_status_check"],
      ["a null to", denied({ safeMetadata: { to: null } }), "AuditLog_metadata_store_status_check"],
      ["a null from", denied({ safeMetadata: { from: null, to: "READY" } }), "AuditLog_metadata_store_status_check"],
      ["a nested object", denied({ safeMetadata: { to: { value: "READY" } } }), "AuditLog_metadata_store_status_check"],
      ["a success without from", event({ safeMetadata: { to: "READY" } }), "AuditLog_metadata_store_status_check"],
      ["a success without a change", event({ safeMetadata: { from: "READY", to: "READY" } }), "AuditLog_metadata_store_status_check"],
      ["metadata over 2048 bytes", denied({ safeMetadata: { to: "READY", x: "a".repeat(2100) } }), /AuditLog_metadata_(shape|store_status)_check/],
    ])("rejects %s", async (_name, row, constraint) => {
      await expectRejected(row, constraint);
    });

    it("rejects JSON null, which is not SQL NULL", async () => {
      await expect(db.$transaction(async (tx) => {
        await tx.$executeRaw`
          INSERT INTO "AuditLog" ("id", "operationId", "action", "outcome", "reasonCode", "actorType",
            "actorScope", "actorUserId", "entityType", "entityId", "storeId", "safeMetadata")
          VALUES (${randomUUID()}, ${randomUUID()}::uuid, 'STORE_STATUS_CHANGE', 'DENIED', 'FORBIDDEN', 'USER',
            'PLATFORM', ${user}, 'STORE', ${store}, ${store}, 'null'::jsonb)
        `;
        throw new Rollback();
      })).rejects.toThrow(/AuditLog_metadata_(shape|store_status)_check/);
    });
  });

  describe("append-only triggers", () => {
    it.each([
      ["UPDATE", (tx: Tx, id: string) => tx.$executeRaw`UPDATE "AuditLog" SET "reasonCode" = NULL WHERE "operationId" = ${id}::uuid`],
      ["DELETE", (tx: Tx, id: string) => tx.$executeRaw`DELETE FROM "AuditLog" WHERE "operationId" = ${id}::uuid`],
      ["TRUNCATE", (tx: Tx) => tx.$executeRaw`TRUNCATE "AuditLog"`],
    ])("refuses %s", async (operation, statement) => {
      const row = denied();

      await expect(db.$transaction(async (tx) => {
        await insert(tx, row);
        await statement(tx, row.operationId);
        throw new Rollback();
      })).rejects.toThrow(`AuditLog is append-only: ${operation} refused`);
    });
  });

  describe("one event per operation", () => {
    it("refuses a second event with the same operationId", async () => {
      const operationId = randomUUID();

      await expect(db.$transaction(async (tx) => {
        await insert(tx, event({ operationId }));
        await insert(tx, denied({ operationId, outcome: "FAILED", reasonCode: "COMMIT_FAILED" }));
        throw new Rollback();
      })).rejects.toThrow(/AuditLog_operationId_key|Unique constraint/);
    });

    it("makes a failure event wait for the open transaction of its operation and take its place after a rollback", async () => {
      const operationId = randomUUID();
      const firstInserted = deferred();
      const releaseFirst = deferred();
      const secondStarted = deferred<number>();
      let secondCount: number | undefined;

      const first = db.$transaction(async (tx) => {
        await insert(tx, event({ operationId }));
        firstInserted.resolve();
        await releaseFirst.promise;
        throw new Rollback();
      }, { timeout: 30000 });

      try {
        await firstInserted.promise;

        const second = db.$transaction(async (tx) => {
          const [{ pid }] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS "pid"`;

          secondStarted.resolve(pid);
          await insert(tx, denied({ operationId, outcome: "FAILED", reasonCode: "COMMIT_FAILED" }));

          const [{ n }] = await tx.$queryRaw<{ n: number }[]>`
            SELECT count(*)::int AS "n" FROM "AuditLog" WHERE "operationId" = ${operationId}::uuid
          `;

          secondCount = n;
          throw new Rollback();
        }, { timeout: 30000 });

        const pid = await secondStarted.promise;

        await waitUntil("the failure event to wait on the open transaction", async () => {
          const [row] = await db.$queryRaw<{ waiting: boolean }[]>`
            SELECT wait_event_type = 'Lock' AS "waiting" FROM pg_stat_activity WHERE pid = ${pid}
          `;

          return row?.waiting;
        });

        releaseFirst.resolve();

        await expect(first).rejects.toBeInstanceOf(Rollback);
        await expect(second).rejects.toBeInstanceOf(Rollback);
        expect(secondCount).toBe(1);
      } finally {
        releaseFirst.resolve();
        await first.catch(() => {});
      }
    }, 60000);
  });

  describe("unique violations as Prisma 7 reports them", () => {
    const data = (e: Event) => e as unknown as Prisma.AuditLogUncheckedCreateInput;

    /** The error of a second tx.auditLog.create. The transaction is aborted after it: nothing else runs in it. */
    async function secondCreateError(first: Event & { id?: string }, second: Event & { id?: string }) {
      let error: unknown;

      await expect(db.$transaction(async (tx) => {
        await tx.auditLog.create({ data: data(first) });
        error = await tx.auditLog.create({ data: data(second) }).catch((caught: unknown) => caught);
        throw new Rollback();
      })).rejects.toBeInstanceOf(Rollback);

      return error as { code?: string; meta?: { driverAdapterError?: { cause?: { constraint?: unknown } } } };
    }

    it("recognises a duplicate operationId from tx.auditLog.create", async () => {
      const operationId = randomUUID();
      const error = await secondCreateError(
        event({ operationId }),
        denied({ operationId, outcome: "FAILED", reasonCode: "COMMIT_FAILED" }),
      );

      console.info("[out2] P2002 operationId constraint", error?.meta?.driverAdapterError?.cause?.constraint);
      expect(error).toMatchObject({ code: "P2002" });
      expect(isOperationIdConflict(error)).toBe(true);
    });

    it("does not take a duplicate primary key for an operationId conflict", async () => {
      const id = `${prefix}-pk`;
      const error = await secondCreateError({ ...event(), id }, { ...denied(), id });

      console.info("[out2] P2002 primary key constraint", error?.meta?.driverAdapterError?.cause?.constraint);
      expect(error).toMatchObject({ code: "P2002" });
      expect(isOperationIdConflict(error)).toBe(false);
    });
  });

  describe("the audit service checks the store's end state (rolled back)", () => {
    type Observed = { error?: string; store: unknown; events: unknown[]; ran: boolean };

    /**
     * Runs the audit service inside one outer transaction that is rolled back at the end. Each transaction of the
     * service becomes a savepoint: its rollback is a real ROLLBACK TO SAVEPOINT, which also leaves a transaction
     * aborted by an SQL error usable again. A platform ADMIN and a store exist only inside the outer transaction.
     */
    async function observe<A extends "STORE_STATUS_CHANGE" | "STORE_KIND_CHANGE">(
      initial: { status: "DRAFT" | "READY" | "ACTIVE"; kind: "DEMO" | "COMMERCIAL" },
      request: Omit<AuditedStoreOperationRequest<A, string>, "storeId">,
    ): Promise<Observed> {
      let observed: Observed | undefined;

      await rolledBack(async (tx) => {
        const audit = {
          $transaction: async (body: (inner: Tx) => Promise<unknown>) => {
            await tx.$executeRaw`SAVEPOINT audit_service`;

            try {
              const result = await body(tx);

              await tx.$executeRaw`RELEASE SAVEPOINT audit_service`;
              return result;
            } catch (error) {
              await tx.$executeRaw`ROLLBACK TO SAVEPOINT audit_service`;
              throw error;
            }
          },
          auditLog: tx.auditLog,
        } as unknown as AuditDatabase;

        await tx.user.create({ data: { id: user, name: "OUT-2 synthetic user", email: `${user}@example.invalid` } });
        await tx.platformMembership.create({ data: { userId: user, role: "ADMIN" } });
        await tx.store.create({ data: { id: store, slug: store, name: "OUT-2 synthetic store", ...initial } });

        let ran = false;
        const error = await executeAuditedStoreOperation(audit, user, {
          ...request,
          storeId: store,
          operation: async (inner, context) => {
            ran = true;
            return request.operation(inner, context);
          },
        }).then(() => undefined, (caught: { code?: string }) => caught.code ?? "UNCODED");

        observed = {
          error,
          ran,
          store: await tx.store.findUnique({ where: { id: store }, select: { status: true, kind: true } }),
          events: (await tx.auditLog.findMany({ where: { storeId: store } }))
            .map(({ outcome, reasonCode, safeMetadata }) => ({ outcome, reasonCode, safeMetadata })),
        };
      });

      return observed!;
    }

    const status = (to: "READY", operation: (tx: Tx) => Promise<unknown>) => ({
      action: "STORE_STATUS_CHANGE" as const,
      to,
      operation: async (tx: Tx) => {
        await operation(tx);
        return "done";
      },
    });

    it("records SUCCEEDED with from read from the locked row when the store holds to", async () => {
      expect(await observe({ status: "DRAFT", kind: "DEMO" }, status("READY", (tx) =>
        tx.store.update({ where: { id: store }, data: { status: "READY" } })))).toEqual({
        error: undefined,
        ran: true,
        store: { status: "READY", kind: "DEMO" },
        events: [{ outcome: "SUCCEEDED", reasonCode: null, safeMetadata: { from: "DRAFT", to: "READY" } }],
      });
    });

    it.each([
      ["changes nothing", async () => {}],
      ["sets another value", (tx: Tx) => tx.store.update({ where: { id: store }, data: { status: "ACTIVE" } })],
      ["also changes kind", (tx: Tx) => tx.store.update({ where: { id: store }, data: { status: "READY", kind: "COMMERCIAL" } })],
      ["deletes the store", (tx: Tx) => tx.store.delete({ where: { id: store } })],
    ])("rolls the business change back and records FAILED INTERNAL_ERROR when the operation %s", async (_name, operation) => {
      expect(await observe({ status: "DRAFT", kind: "DEMO" }, status("READY", operation))).toEqual({
        error: "INTERNAL_ERROR",
        ran: true,
        store: { status: "DRAFT", kind: "DEMO" },
        events: [{ outcome: "FAILED", reasonCode: "INTERNAL_ERROR", safeMetadata: { to: "READY" } }],
      });
    });

    it("rolls a kind change back that also changes status", async () => {
      expect(await observe({ status: "ACTIVE", kind: "DEMO" }, {
        action: "STORE_KIND_CHANGE",
        to: "COMMERCIAL",
        operation: async (tx: Tx) => {
          await tx.store.update({ where: { id: store }, data: { kind: "COMMERCIAL", status: "READY" } });
          return "done";
        },
      })).toEqual({
        error: "INTERNAL_ERROR",
        ran: true,
        store: { status: "ACTIVE", kind: "DEMO" },
        events: [{ outcome: "FAILED", reasonCode: "INTERNAL_ERROR", safeMetadata: { to: "COMMERCIAL" } }],
      });
    });

    it("does not run the operation when the store already holds to", async () => {
      expect(await observe({ status: "READY", kind: "DEMO" }, status("READY", async () => {}))).toEqual({
        error: "INVALID_TRANSITION",
        ran: false,
        store: { status: "READY", kind: "DEMO" },
        events: [{ outcome: "FAILED", reasonCode: "INVALID_TRANSITION", safeMetadata: { to: "READY" } }],
      });
    });
  });

  describe("size measure", () => {
    it("matches octet_length of the jsonb text in PostgreSQL for every allowed metadata", async () => {
      for (const definition of Object.values(AUDIT_ACTIONS)) {
        for (const from of definition.values) {
          const samples: Record<string, string>[] = [{ from, to: definition.values[0] }, { to: from }];

          for (const metadata of samples) {
            const [{ n }] = await db.$queryRaw<{ n: number }[]>`
              SELECT octet_length(${JSON.stringify(metadata)}::jsonb::text)::int AS "n"
            `;

            expect(safeMetadataByteLength(metadata)).toBe(n);
          }
        }
      }
    });
  });

  describe("PostgreSQL atomicity", () => {
    it("undoes a store change when the audit insert of the same transaction fails", async () => {
      await expect(db.$transaction(async (tx) => {
        await tx.store.create({ data: { id: store, slug: store, name: "OUT-2 synthetic store" } });
        await tx.store.update({ where: { id: store }, data: { status: "READY" } });
        await insert(tx, event({ safeMetadata: { from: "DRAFT", to: "DRAFT" } }));
      })).rejects.toThrow("AuditLog_metadata_store_status_check");

      expect(await db.store.count({ where: { id: store } })).toBe(0);
    });
  });
});
