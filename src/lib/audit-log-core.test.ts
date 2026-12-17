import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import {
  executeAuditedStoreOperation,
  isOperationIdConflict,
  type AuditDatabase,
  type AuditedStoreOperationRequest,
} from "./audit-log-core";
import { AuditedOperationError, AuditOutcomeError, isAuditReasonFor } from "./audit-log-policy";

/**
 * The audit service against an in-memory transaction double: a transaction commits its audit rows and its store
 * change only when its body resolves and no commit error is injected. Real PostgreSQL behaviour (locks, CHECKs, triggers, the unique
 * index) is covered by the opt-in DEV database tests.
 */

type Row = Record<string, unknown>;

type StoreState = { id: string; status: string; kind: string; createdAt: string };

type Setup = {
  platformRole?: string | null;
  storeRole?: string | null;
  store?: Omit<StoreState, "createdAt"> | null;
  /** Called for each audit insert; throw to make it fail. */
  onAuditCreate?: (data: Row, transaction: number) => void;
  /** An error raised after the body of the given transaction resolved: a commit with an unknown result. */
  commitError?: (transaction: number) => unknown;
  /** The event already stored under the operationId, read after a unique conflict. */
  existing?: () => Promise<Row | null>;
};

const USER = "user_1";
const STORE = "store_1";
const CREATED = "2026-12-01 00:00:00";
const SECRET = "postgresql://owner:hunter2@db.internal/neondb";

function setup(options: Setup = {}) {
  const steps: string[] = [];
  const committed: Row[] = [];
  const transactionOptions: unknown[] = [];
  let transactions = 0;

  let store: StoreState | null = options.store === undefined
    ? { id: STORE, status: "DRAFT", kind: "DEMO", createdAt: CREATED }
    : options.store && { ...options.store, createdAt: CREATED };

  const database = {
    $transaction: vi.fn(async (body: (tx: unknown) => Promise<unknown>, settings: unknown) => {
      const index = transactions++;
      const pending: Row[] = [];
      // What the operation sees and changes (see move()); the committed store only on commit.
      const state = { store: store && { ...store } };

      transactionOptions.push(settings);

      const tx = {
        state,
        $executeRaw: vi.fn(async () => {
          steps.push(`${index}:lock_timeout`);
          return 0;
        }),
        $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
          const sql = strings.join("?");

          if (sql.includes(`FROM "PlatformMembership"`)) {
            steps.push(`${index}:platform FOR SHARE`);
            return options.platformRole ? [{ role: options.platformRole }] : [];
          }

          if (sql.includes(`FROM "StoreMembership"`)) {
            steps.push(`${index}:store membership FOR SHARE`);
            return options.storeRole ? [{ role: options.storeRole }] : [];
          }

          if (sql.includes(`FROM "Store" WHERE`)) {
            steps.push(`${index}:store ${sql.includes("FOR UPDATE") ? "FOR UPDATE" : "read"}`);
            return state.store ? [{ ...state.store }] : [];
          }

          throw new Error(`unexpected query: ${sql}`);
        }),
        auditLog: {
          create: vi.fn(async ({ data }: { data: Row }) => {
            steps.push(`${index}:audit ${String(data.outcome)}`);
            // As the reason CHECKs of the migration: never an unknown reason or one of another outcome.
            if (!isAuditReasonFor(String(data.outcome), data.reasonCode)) throw new Error("reason CHECK violated");
            options.onAuditCreate?.(data, index);
            pending.push(data);
            return data;
          }),
        },
      };

      const result = await body(tx);
      const commitError = options.commitError?.(index);

      if (commitError) throw commitError;

      committed.push(...pending);
      store = state.store;
      return result;
    }),
    auditLog: {
      findUnique: vi.fn(async () => (options.existing ? options.existing() : null)),
    },
  };

  return {
    database: database as unknown as AuditDatabase,
    raw: database,
    steps,
    committed,
    transactionOptions,
    /** The store as committed. */
    store: () => store,
  };
}

/** The operation's change to the store row, in the transaction double. null deletes the row. */
function move(tx: unknown, change: Partial<StoreState> | null) {
  const state = (tx as { state: { store: StoreState | null } }).state;

  state.store = change && state.store && { ...state.store, ...change };
}

function statusChange(
  operation?: AuditedStoreOperationRequest<"STORE_STATUS_CHANGE", string>["operation"],
): AuditedStoreOperationRequest<"STORE_STATUS_CHANGE", string> {
  return {
    action: "STORE_STATUS_CHANGE",
    storeId: STORE,
    to: "READY",
    operation: operation ?? (async (tx) => {
      move(tx, { status: "READY" });
      return "done";
    }),
  };
}

function kindChange(
  operation?: AuditedStoreOperationRequest<"STORE_KIND_CHANGE", string>["operation"],
): AuditedStoreOperationRequest<"STORE_KIND_CHANGE", string> {
  return {
    action: "STORE_KIND_CHANGE",
    storeId: STORE,
    to: "COMMERCIAL",
    operation: operation ?? (async (tx) => {
      move(tx, { kind: "COMMERCIAL" });
      return "done";
    }),
  };
}

function uniqueViolation(index = "AuditLog_operationId_key") {
  return Object.assign(new Error("Unique constraint failed"), {
    code: "P2002",
    meta: {
      driverAdapterError: {
        cause: { kind: "UniqueConstraintViolation", constraint: { index } },
      },
    },
  });
}

let logs: MockInstance<typeof console.error>;

beforeEach(() => {
  logs = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  logs.mockRestore();
});

function loggedEvents() {
  return logs.mock.calls.map((call) => call[0]);
}

function expectNoSecretLogged() {
  expect(JSON.stringify(logs.mock.calls)).not.toContain("hunter2");
}

describe("audited operation success", () => {
  it("authorizes, locks, runs and records SUCCEEDED in one transaction, in the fixed lock order", async () => {
    const { database, steps, committed, transactionOptions } = setup({ platformRole: "ADMIN" });
    const operation = vi.fn(async (tx: unknown) => {
      steps.push("0:operation");
      move(tx, { status: "READY" });
      return "done";
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange(operation)))
      .resolves.toBe("done");

    expect(steps).toEqual([
      "0:lock_timeout",
      "0:platform FOR SHARE",
      "0:store membership FOR SHARE",
      "0:store FOR UPDATE",
      "0:operation",
      "0:store read",
      "0:audit SUCCEEDED",
    ]);
    expect(transactionOptions).toEqual([
      { isolationLevel: "ReadCommitted", maxWait: 5000, timeout: 10000 },
    ]);
    expect(committed).toEqual([{
      operationId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      action: "STORE_STATUS_CHANGE",
      outcome: "SUCCEEDED",
      reasonCode: null,
      actorType: "USER",
      actorScope: "PLATFORM",
      actorUserId: USER,
      actorRole: "ADMIN",
      actorSellerId: null,
      storeId: STORE,
      entityType: "STORE",
      entityId: STORE,
      safeMetadata: { from: "DRAFT", to: "READY" },
    }]);
  });

  it("gives the operation a frozen actor and a frozen locked store", async () => {
    const { database } = setup({ platformRole: "OWNER" });
    let seen: { actor: object; store: object } | undefined;

    await executeAuditedStoreOperation(database, USER, statusChange(async (tx, context) => {
      seen = context;
      move(tx, { status: "READY" });
      return "done";
    }));

    expect(seen?.actor).toEqual({ type: "USER", userId: USER, scope: "PLATFORM", role: "OWNER" });
    expect(Object.isFrozen(seen?.actor)).toBe(true);
    expect(seen?.store).toEqual({ id: STORE, status: "DRAFT", kind: "DEMO" });
    expect(Object.isFrozen(seen?.store)).toBe(true);
  });

  it("uses a new operationId for every operation", async () => {
    const first = setup({ platformRole: "ADMIN" });
    const second = setup({ platformRole: "ADMIN" });

    await executeAuditedStoreOperation(first.database, USER, statusChange());
    await executeAuditedStoreOperation(second.database, USER, statusChange());

    expect(first.committed[0].operationId).not.toBe(second.committed[0].operationId);
  });
});

describe("audited operation authorization", () => {
  it("records DENIED without running the operation when the user has no membership", async () => {
    const { database, committed, steps } = setup();
    const operation = vi.fn();

    const error = await executeAuditedStoreOperation(database, USER, statusChange(operation))
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(AuditedOperationError);
    expect(error.code).toBe("FORBIDDEN");
    expect(operation).not.toHaveBeenCalled();
    expect(steps.filter((step) => step.includes("store "))).toEqual(["0:store membership FOR SHARE"]);
    expect(committed).toEqual([expect.objectContaining({
      outcome: "DENIED",
      reasonCode: "FORBIDDEN",
      actorScope: "PLATFORM",
      actorRole: null,
      actorUserId: USER,
      storeId: STORE,
      entityId: STORE,
      safeMetadata: { to: "READY" },
    })]);
  });

  it("records the store context of a store member it refuses (the attempt, not a right)", async () => {
    const { database, committed } = setup({ storeRole: "OWNER" });

    await expect(executeAuditedStoreOperation(database, USER, statusChange()))
      .rejects.toMatchObject({ code: "FORBIDDEN" });

    expect(committed).toEqual([expect.objectContaining({
      outcome: "DENIED",
      actorScope: "STORE",
      actorRole: "OWNER",
    })]);
  });

  it("treats an unknown role in the database as no membership", async () => {
    const { database, committed } = setup({ platformRole: "SUPERUSER", storeRole: "ROOT" });

    await expect(executeAuditedStoreOperation(database, USER, statusChange()))
      .rejects.toMatchObject({ code: "FORBIDDEN" });

    expect(committed).toEqual([expect.objectContaining({
      outcome: "DENIED",
      actorScope: "PLATFORM",
      actorRole: null,
    })]);
  });

  it("records FAILED TARGET_NOT_FOUND for an authorized user and a well-formed id of no store", async () => {
    const { database, committed } = setup({ platformRole: "ADMIN", store: null });
    const operation = vi.fn();

    await expect(executeAuditedStoreOperation(database, USER, statusChange(operation)))
      .rejects.toMatchObject({ code: "TARGET_NOT_FOUND" });

    expect(operation).not.toHaveBeenCalled();
    expect(committed).toEqual([expect.objectContaining({
      outcome: "FAILED",
      reasonCode: "TARGET_NOT_FOUND",
      actorScope: "PLATFORM",
      actorRole: "ADMIN",
    })]);
  });

  it("records nothing for a store id that is not a plain id", async () => {
    const { database, raw } = setup({ platformRole: "ADMIN" });

    for (const storeId of ["", "a b", "x".repeat(65), "s1'; DROP TABLE \"AuditLog\"; --"]) {
      await expect(executeAuditedStoreOperation(database, USER, { ...statusChange(), storeId }))
        .rejects.toMatchObject({ code: "TARGET_NOT_FOUND" });
    }

    expect(raw.$transaction).not.toHaveBeenCalled();
    expect(loggedEvents()).toEqual(Array(4).fill("[audit] AUDIT_TARGET_REJECTED"));
  });

  it("refuses a user id that is not a plain id, before any database access", async () => {
    const { database, raw } = setup({ platformRole: "ADMIN" });

    await expect(executeAuditedStoreOperation(database, "", statusChange())).rejects.toThrow("UNAUTHORIZED");
    await expect(executeAuditedStoreOperation(database, "a@b.ch", statusChange())).rejects.toThrow("UNAUTHORIZED");

    expect(raw.$transaction).not.toHaveBeenCalled();
  });

  it("refuses an intended value outside the action's enum before any database access", async () => {
    const { database, raw } = setup({ platformRole: "ADMIN" });

    await expect(executeAuditedStoreOperation(database, USER, {
      ...statusChange(),
      to: "LIVE" as never,
    })).rejects.toThrow();

    expect(raw.$transaction).not.toHaveBeenCalled();
  });

  it("refuses an unknown action", async () => {
    const { database, raw } = setup({ platformRole: "ADMIN" });

    await expect(executeAuditedStoreOperation(database, USER, {
      ...statusChange(),
      action: "STORE_DELETE",
    } as unknown as ReturnType<typeof statusChange>)).rejects.toThrow("AUDIT_ACTION_UNKNOWN");

    expect(raw.$transaction).not.toHaveBeenCalled();
  });
});

describe("audited operation failures", () => {
  it("rolls back and records the operation's own refusal", async () => {
    const { database, committed, raw } = setup({ platformRole: "ADMIN" });
    const refusal = new AuditedOperationError("INVALID_TRANSITION");
    const operation = vi.fn(async () => {
      throw refusal;
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange(operation)))
      .rejects.toBe(refusal);

    expect(operation).toHaveBeenCalledTimes(1);
    expect(raw.$transaction).toHaveBeenCalledTimes(2);
    expect(committed).toEqual([expect.objectContaining({
      outcome: "FAILED",
      reasonCode: "INVALID_TRANSITION",
      actorRole: "ADMIN",
      safeMetadata: { to: "READY" },
    })]);
  });

  it("does not let an operation claim a reason it may not give", async () => {
    const { database, committed } = setup({ platformRole: "ADMIN" });

    await expect(executeAuditedStoreOperation(database, USER, statusChange(async () => {
      throw new AuditedOperationError("FORBIDDEN");
    }))).rejects.toMatchObject({ code: "FORBIDDEN" });

    expect(committed).toEqual([expect.objectContaining({ outcome: "FAILED", reasonCode: "INTERNAL_ERROR" })]);
  });

  it("records INTERNAL_ERROR without the message and rethrows the original error", async () => {
    const { database, committed } = setup({ platformRole: "ADMIN" });
    const original = new Error(SECRET);

    await expect(executeAuditedStoreOperation(database, USER, statusChange(async () => {
      throw original;
    }))).rejects.toBe(original);

    expect(committed).toEqual([expect.objectContaining({ outcome: "FAILED", reasonCode: "INTERNAL_ERROR" })]);
    expect(JSON.stringify(committed)).not.toContain("hunter2");
  });

  it("records TIMEOUT for an expired transaction", async () => {
    const { database, committed } = setup({ platformRole: "ADMIN" });

    await expect(executeAuditedStoreOperation(database, USER, statusChange(async () => {
      throw Object.assign(new Error("Transaction already closed"), { code: "P2028" });
    }))).rejects.toMatchObject({ code: "P2028" });

    expect(committed).toEqual([expect.objectContaining({ reasonCode: "TIMEOUT" })]);
  });

  it("rolls the business change back when the SUCCEEDED event cannot be written", async () => {
    const original = new Error("insert failed");
    const { database, committed, steps } = setup({
      platformRole: "ADMIN",
      onAuditCreate: (data) => {
        if (data.outcome === "SUCCEEDED") throw original;
      },
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange(async (tx) => {
      steps.push("0:operation");
      move(tx, { status: "READY" });
      return "done";
    }))).rejects.toBe(original);

    expect(committed.some((row) => row.outcome === "SUCCEEDED")).toBe(false);
    expect(committed).toEqual([expect.objectContaining({ outcome: "FAILED", reasonCode: "AUDIT_WRITE_FAILED" })]);
  });

  it("logs safe fields only and keeps the original error when the failure event cannot be written", async () => {
    const original = new AuditedOperationError("CONFLICT");
    const { database, committed } = setup({
      platformRole: "ADMIN",
      onAuditCreate: () => {
        throw new Error(SECRET);
      },
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange(async () => {
      throw original;
    }))).rejects.toBe(original);

    expect(committed).toEqual([]);
    expect(logs).toHaveBeenCalledWith("[audit] AUDIT_FAILURE_RECORD_FAILED", {
      operationId: expect.any(String),
      action: "STORE_STATUS_CHANGE",
      reasonCode: "CONFLICT",
    });
    expectNoSecretLogged();
  });

  it("keeps the original denial when the DENIED event cannot be written", async () => {
    const { database } = setup({
      onAuditCreate: () => {
        throw new Error("database unavailable");
      },
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange()))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(loggedEvents()).toEqual(["[audit] AUDIT_FAILURE_RECORD_FAILED"]);
  });

  it("never retries the operation", async () => {
    const { database, raw } = setup({ platformRole: "ADMIN", commitError: (index) => (index === 0 ? new Error("x") : null) });
    const operation = vi.fn(async (tx: unknown) => {
      move(tx, { status: "READY" });
      return "done";
    });

    await executeAuditedStoreOperation(database, USER, statusChange(operation)).catch(() => {});

    expect(operation).toHaveBeenCalledTimes(1);
    expect(raw.$transaction).toHaveBeenCalledTimes(2);
  });
});

describe("audited operation with an unknown commit result", () => {
  const lostConnection = () => Object.assign(new Error(`Connection lost ${SECRET}`), { code: "P1017" });

  it("records FAILED COMMIT_FAILED when the failure event can be written: the operation did not commit", async () => {
    const original = lostConnection();
    const { database, committed } = setup({
      platformRole: "ADMIN",
      commitError: (index) => (index === 0 ? original : null),
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange())).rejects.toBe(original);

    expect(committed).toEqual([expect.objectContaining({ outcome: "FAILED", reasonCode: "COMMIT_FAILED" })]);
  });

  it("confirms the commit only from a matching SUCCEEDED event under the same operationId", async () => {
    const original = lostConnection();
    let operationId = "";
    const { database, raw } = setup({
      platformRole: "ADMIN",
      onAuditCreate: (data, index) => {
        if (index === 0) operationId = String(data.operationId);
        if (index === 1) throw uniqueViolation();
      },
      commitError: (index) => (index === 0 ? original : null),
      existing: async () => ({
        operationId,
        outcome: "SUCCEEDED",
        action: "STORE_STATUS_CHANGE",
        actorType: "USER",
        actorUserId: USER,
        entityType: "STORE",
        entityId: STORE,
        storeId: STORE,
      }),
    });

    const error = await executeAuditedStoreOperation(database, USER, statusChange()).catch((caught) => caught);

    expect(error).toBeInstanceOf(AuditOutcomeError);
    expect(error.code).toBe("OPERATION_COMMITTED_AFTER_ERROR");
    expect(error.operationId).toBe(operationId);
    expect(error.cause).toBe(original);
    expect(raw.auditLog.findUnique).toHaveBeenCalledWith({ where: { operationId } });
    expect(loggedEvents()).toEqual(["[audit] AUDIT_COMMITTED_AFTER_ERROR"]);
    expectNoSecretLogged();
  });

  it.each(["FAILED", "DENIED"])("does not take an existing %s event for a success", async (outcome) => {
    const original = lostConnection();
    const { database } = setup({
      platformRole: "ADMIN",
      onAuditCreate: (_data, index) => {
        if (index === 1) throw uniqueViolation();
      },
      commitError: (index) => (index === 0 ? original : null),
      existing: async () => ({
        outcome,
        action: "STORE_STATUS_CHANGE",
        actorType: "USER",
        actorUserId: USER,
        entityType: "STORE",
        entityId: STORE,
        storeId: STORE,
      }),
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange())).rejects.toBe(original);
  });

  it.each([
    ["another action", { action: "STORE_KIND_CHANGE" }],
    ["another entity", { entityId: "store_2", storeId: "store_2" }],
    ["another actor", { actorUserId: "user_2" }],
    ["a system actor", { actorType: "SYSTEM", actorUserId: null }],
  ])("keeps the outcome unknown when the existing event names %s", async (_name, difference) => {
    const original = lostConnection();
    const { database } = setup({
      platformRole: "ADMIN",
      onAuditCreate: (_data, index) => {
        if (index === 1) throw uniqueViolation();
      },
      commitError: (index) => (index === 0 ? original : null),
      existing: async () => ({
        outcome: "SUCCEEDED",
        action: "STORE_STATUS_CHANGE",
        actorType: "USER",
        actorUserId: USER,
        entityType: "STORE",
        entityId: STORE,
        storeId: STORE,
        ...difference,
      }),
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange()))
      .rejects.toMatchObject({ name: "AuditOutcomeError", code: "OUTCOME_UNKNOWN", cause: original });
    expect(loggedEvents()).toEqual(["[audit] AUDIT_OUTCOME_UNKNOWN"]);
  });

  it.each([
    ["the event cannot be read", async () => {
      throw new Error(SECRET);
    }],
    ["no event is found", async () => null],
  ])("keeps the outcome unknown when %s after a conflict", async (_name, existing) => {
    const original = lostConnection();
    const { database } = setup({
      platformRole: "ADMIN",
      onAuditCreate: (_data, index) => {
        if (index === 1) throw uniqueViolation();
      },
      commitError: (index) => (index === 0 ? original : null),
      existing,
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange()))
      .rejects.toMatchObject({ code: "OUTCOME_UNKNOWN", cause: original });
    expectNoSecretLogged();
  });

  it("keeps the outcome unknown when the failure event cannot be written at all", async () => {
    const original = lostConnection();
    const { database, committed } = setup({
      platformRole: "ADMIN",
      onAuditCreate: (_data, index) => {
        if (index === 1) throw new Error("lock timeout");
      },
      commitError: (index) => (index === 0 ? original : null),
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange()))
      .rejects.toMatchObject({ code: "OUTCOME_UNKNOWN", cause: original });

    expect(committed).toEqual([]);
    expect(loggedEvents()).toEqual(["[audit] AUDIT_OUTCOME_UNKNOWN"]);
  });

  it("does not read a unique conflict on another constraint as a decided operation", async () => {
    const original = lostConnection();
    const { database, raw } = setup({
      platformRole: "ADMIN",
      onAuditCreate: (_data, index) => {
        if (index === 1) throw uniqueViolation("AuditLog_pkey");
      },
      commitError: (index) => (index === 0 ? original : null),
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange()))
      .rejects.toMatchObject({ code: "OUTCOME_UNKNOWN" });
    expect(raw.auditLog.findUnique).not.toHaveBeenCalled();
  });

  it("does not treat a definite failure as unknown when its event cannot be written", async () => {
    const original = new AuditedOperationError("CONFLICT");
    const { database } = setup({
      platformRole: "ADMIN",
      onAuditCreate: () => {
        throw uniqueViolation("AuditLog_pkey");
      },
    });

    await expect(executeAuditedStoreOperation(database, USER, statusChange(async () => {
      throw original;
    }))).rejects.toBe(original);
    expect(loggedEvents()).toEqual(["[audit] AUDIT_FAILURE_RECORD_FAILED"]);
  });
});

describe("operationId conflict detection", () => {
  it("recognises the unique index of operationId by name or by its single field", () => {
    expect(isOperationIdConflict(uniqueViolation())).toBe(true);
    expect(isOperationIdConflict({
      code: "P2002",
      meta: { driverAdapterError: { cause: { constraint: { fields: ['"operationId"'] } } } },
    })).toBe(true);
  });

  it("rejects any other error", () => {
    expect(isOperationIdConflict(uniqueViolation("AuditLog_pkey"))).toBe(false);
    expect(isOperationIdConflict({
      code: "P2002",
      meta: { driverAdapterError: { cause: { constraint: { fields: ["id"] } } } },
    })).toBe(false);
    expect(isOperationIdConflict({
      code: "P2002",
      meta: { driverAdapterError: { cause: { constraint: { fields: ["operationId", "id"] } } } },
    })).toBe(false);
    expect(isOperationIdConflict({ code: "P2002" })).toBe(false);
    expect(isOperationIdConflict({ code: "P2003", meta: uniqueViolation().meta })).toBe(false);
    expect(isOperationIdConflict(new Error("AuditLog_operationId_key"))).toBe(false);
    expect(isOperationIdConflict(null)).toBe(false);
  });
});

/** Both audited actions, each with a value to move to, a wrong value (if the enum has one) and the other field. */
const ACTIONS = [
  {
    name: "STORE_STATUS_CHANGE",
    request: statusChange,
    field: "status",
    other: "kind",
    initial: { id: STORE, status: "DRAFT", kind: "DEMO" },
    to: "READY",
    wrong: "ACTIVE",
    otherValue: "COMMERCIAL",
  },
  {
    name: "STORE_KIND_CHANGE",
    request: kindChange,
    field: "kind",
    other: "status",
    initial: { id: STORE, status: "ACTIVE", kind: "DEMO" },
    to: "COMMERCIAL",
    wrong: null,
    otherValue: "PAUSED",
  },
] as const;

describe.each(ACTIONS)("$name records the store's actual change", (action) => {
  type Operation = (tx: unknown) => Promise<string>;
  const run = (database: AuditDatabase, operation?: Operation) =>
    executeAuditedStoreOperation(database, USER, action.request(operation as never) as never);

  function expectRolledBack(
    { committed, store }: ReturnType<typeof setup>,
    initial: Omit<StoreState, "createdAt"> = action.initial,
  ) {
    expect(store()).toEqual({ ...initial, createdAt: CREATED });
    expect(committed).toEqual([expect.objectContaining({
      outcome: "FAILED",
      reasonCode: "INTERNAL_ERROR",
      safeMetadata: { to: action.to },
    })]);
    expect(loggedEvents()).toEqual(["[audit] AUDIT_STATE_MISMATCH"]);
  }

  it("takes from out of the locked store row and commits the change with SUCCEEDED", async () => {
    const initial = { ...action.initial, [action.field]: action.field === "status" ? "PAUSED" : "DEMO" };
    const double = setup({ platformRole: "ADMIN", store: initial });

    await expect(run(double.database)).resolves.toBe("done");

    expect(double.store()).toEqual({ ...initial, [action.field]: action.to, createdAt: CREATED });
    expect(double.committed).toEqual([expect.objectContaining({
      action: action.name,
      outcome: "SUCCEEDED",
      safeMetadata: { from: initial[action.field], to: action.to },
    })]);
  });

  it("follows the order authorize, lock, operation, verify, audit", async () => {
    const double = setup({ platformRole: "ADMIN", store: action.initial });

    await run(double.database, async (tx) => {
      double.steps.push("0:operation");
      move(tx, { [action.field]: action.to });
      return "done";
    });

    expect(double.steps).toEqual([
      "0:lock_timeout",
      "0:platform FOR SHARE",
      "0:store membership FOR SHARE",
      "0:store FOR UPDATE",
      "0:operation",
      "0:store read",
      "0:audit SUCCEEDED",
    ]);
  });

  it("cannot be told a from by the operation's return value", async () => {
    const double = setup({ platformRole: "ADMIN", store: action.initial });
    const forged = { result: "done", from: action.to, to: action.to };

    await expect(run(double.database, async (tx) => {
      move(tx, { [action.field]: action.to });
      return forged as never;
    })).resolves.toBe(forged);

    expect(double.committed).toEqual([expect.objectContaining({
      safeMetadata: { from: action.initial[action.field], to: action.to },
    })]);
  });

  it("does not run the operation when the store already holds the value: FAILED INVALID_TRANSITION", async () => {
    const initial = { ...action.initial, [action.field]: action.to };
    const double = setup({ platformRole: "ADMIN", store: initial });
    const operation = vi.fn();

    await expect(run(double.database, operation)).rejects.toMatchObject({
      name: "AuditedOperationError",
      code: "INVALID_TRANSITION",
    });

    expect(operation).not.toHaveBeenCalled();
    expect(double.steps).not.toContain("0:store read");
    expect(double.committed).toEqual([expect.objectContaining({
      outcome: "FAILED",
      reasonCode: "INVALID_TRANSITION",
      safeMetadata: { to: action.to },
    })]);
  });

  it("rolls back an operation that changes nothing, without SUCCEEDED", async () => {
    const double = setup({ platformRole: "ADMIN", store: action.initial });

    await expect(run(double.database, async () => "done"))
      .rejects.toMatchObject({ name: "AuditedOperationError", code: "INTERNAL_ERROR" });

    expectRolledBack(double);
  });

  // StoreKind has no third value: for a kind change a wrong value is no change, tested above.
  if (action.wrong) {
    const wrong = action.wrong;

    it(`rolls back an operation that moves the store to ${wrong} instead`, async () => {
      const double = setup({ platformRole: "ADMIN", store: action.initial });

      await expect(run(double.database, async (tx) => {
        move(tx, { [action.field]: wrong });
        return "done";
      })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });

      expectRolledBack(double);
    });
  }

  it(`rolls back an operation that also changes ${action.other}`, async () => {
    const double = setup({ platformRole: "ADMIN", store: action.initial });

    await expect(run(double.database, async (tx) => {
      move(tx, { [action.field]: action.to, [action.other]: action.otherValue });
      return "done";
    })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });

    expectRolledBack(double);
  });

  it.each([
    ["deletes the store", null],
    ["replaces the store by a new row of the same id", { createdAt: "2026-12-17 00:00:00" }],
  ])("rolls back an operation that %s", async (_name, change) => {
    const double = setup({ platformRole: "ADMIN", store: action.initial });

    await expect(run(double.database, async (tx) => {
      move(tx, change && { ...change, [action.field]: action.to });
      return "done";
    })).rejects.toMatchObject({ code: "INTERNAL_ERROR" });

    expectRolledBack(double);
  });

  it("tells a refused user nothing about the store: the same error and event for any store", async () => {
    const stores = [action.initial, { ...action.initial, [action.field]: action.to }, null];
    const outcomes = [];

    for (const store of stores) {
      const double = setup({ storeRole: "VIEWER", store });
      const error = (await run(double.database).catch((caught: unknown) => caught)) as AuditedOperationError;

      expect(double.steps.some((step) => /store (FOR UPDATE|read)/.test(step))).toBe(false);
      outcomes.push({
        error: [error.name, error.code, error.message],
        events: double.committed.map((event) => ({ ...event, operationId: "<generated>" })),
      });
    }

    expect(outcomes[0]).toEqual({
      error: ["AuditedOperationError", "FORBIDDEN", "FORBIDDEN"],
      events: [expect.objectContaining({ outcome: "DENIED", reasonCode: "FORBIDDEN", safeMetadata: { to: action.to } })],
    });
    expect(outcomes[1]).toEqual(outcomes[0]);
    expect(outcomes[2]).toEqual(outcomes[0]);
  });

  it("does not take a commit with an unknown result for a failure", async () => {
    const original = Object.assign(new Error("Connection lost"), { code: "P1017" });
    const double = setup({
      platformRole: "ADMIN",
      store: action.initial,
      onAuditCreate: (_data, index) => {
        if (index === 1) throw new Error("database unavailable");
      },
      commitError: (index) => (index === 0 ? original : null),
    });

    const error = (await run(double.database).catch((caught: unknown) => caught)) as AuditOutcomeError;

    expect(error).toBeInstanceOf(AuditOutcomeError);
    expect(error).not.toBeInstanceOf(AuditedOperationError);
    expect(error.code).toBe("OUTCOME_UNKNOWN");
    expect(double.committed).toEqual([]);
  });
});
