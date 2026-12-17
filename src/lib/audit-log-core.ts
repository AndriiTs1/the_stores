import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import {
  PlatformAccessRole,
  StoreAccessRole,
  type AuditAction,
  type StoreKind,
  type StoreStatus,
} from "@/generated/prisma/enums";
import {
  AUDIT_ACTIONS,
  AuditedOperationError,
  AuditOutcomeError,
  buildSafeMetadata,
  isAuditId,
  OPERATION_REASON_CODES,
  type AuditActionValue,
  type AuditReasonCode,
  type AuditSafeMetadata,
  type FailedReasonCode,
} from "./audit-log-policy";
import { hasStorePermission } from "./store-role-policy";

/**
 * The audit service itself. Import it only through audit-log.ts, which supplies the authenticated user (an ESLint
 * rule enforces this): whoever calls this module directly could name any user.
 *
 * One audited operation:
 *   1. one transaction: lock the actor's memberships, authorize, lock the store, run the operation, check the
 *      store's actual state, write the SUCCEEDED event. Any error rolls all of it back.
 *   2. after a rollback, a separate transaction writes the DENIED or FAILED event under the same operationId.
 *
 * operationId is unique, so an operation has exactly one event. That also settles a commit whose result is
 * unknown (the connection lost after COMMIT was sent): the failure event waits on the unique index for the
 * original transaction and can only be written if it did not commit.
 *
 * Lock order, the same for every audited operation, so two of them cannot deadlock:
 *   PlatformMembership → StoreMembership → Store → the operation's own rows → AuditLog.
 *
 * The event states what the database shows, not what the operation says: "from" is the locked store's value
 * before the operation, and the store must hold "to" afterwards, with its other lifecycle field unchanged. This
 * proves the end state of the store, not the absence of every other change an operation could make: audited
 * operations are narrow lifecycle changes, never a general way to change data under an audit event.
 */

export type AuditDatabase = Pick<PrismaClient, "$transaction" | "auditLog">;

export type AuditTransaction = Prisma.TransactionClient;

/** Who acts, as read from the database inside the transaction. Read-only: the operation cannot change it. */
export type AuditActor = Readonly<{
  type: "USER";
  userId: string;
  scope: "PLATFORM" | "STORE";
  role: string;
}>;

export type LockedStore = Readonly<{ id: string; status: StoreStatus; kind: StoreKind }>;

export type AuditedStoreOperationRequest<A extends AuditAction, R> = {
  action: A;
  /** The target store, resolved on the server (never taken from a form). */
  storeId: string;
  /** The value the operation moves the store to. */
  to: AuditActionValue<A>;
  /**
   * The business change: moves the store's field of the action to "to" and changes no other lifecycle field. Runs
   * inside the audit transaction with the store row locked; never called when the store already holds "to".
   * Throw AuditedOperationError("INVALID_TRANSITION" | "CONFLICT") to refuse.
   */
  operation: (tx: AuditTransaction, context: { actor: AuditActor; store: LockedStore }) => Promise<R>;
};

/** The settings every audit transaction runs with. */
const TRANSACTION_OPTIONS = {
  isolationLevel: "ReadCommitted",
  maxWait: 5000,
  timeout: 10000,
} as const;

type Stage = "authorize" | "operation" | "verify" | "audit" | "commit";

/**
 * The store row as read in the transaction. createdAt, as PostgreSQL prints it, tells the same row from one
 * deleted and inserted again under the same id.
 */
type StoreRow = { id: string; status: StoreStatus; kind: StoreKind; createdAt: string };

/** Where the attempt was made, for its DENIED or FAILED event: the context sought, not a confirmed right. */
type AttemptContext = { scope: "PLATFORM" | "STORE"; role: string | null };

class Refusal extends Error {
  constructor(
    readonly outcome: "DENIED" | "FAILED",
    readonly code: AuditReasonCode,
  ) {
    super(code);
  }

  static denied() {
    return new Refusal("DENIED", "FORBIDDEN");
  }

  static failed(code: FailedReasonCode) {
    return new Refusal("FAILED", code);
  }
}

export async function executeAuditedStoreOperation<A extends AuditAction, R>(
  database: AuditDatabase,
  userId: string,
  request: AuditedStoreOperationRequest<A, R>,
): Promise<R> {
  const { action, storeId, to } = request;
  const definition = AUDIT_ACTIONS[action];
  const operationId = randomUUID();

  if (!definition) throw new Error("AUDIT_ACTION_UNKNOWN");

  if (!isAuditId(userId)) {
    logAudit("AUDIT_ACTOR_REJECTED", { operationId, action });
    throw new Error("UNAUTHORIZED");
  }

  if (!isAuditId(storeId)) {
    // Not a well-formed id: nothing safe to record.
    logAudit("AUDIT_TARGET_REJECTED", { operationId, action });
    throw new AuditedOperationError("TARGET_NOT_FOUND");
  }

  // Throws before any write when the intended value is not one of the action's.
  buildSafeMetadata(action, "FAILED", { to });

  let stage = "authorize" as Stage; // advanced inside the transaction callback
  let attempt = { scope: "PLATFORM", role: null } as AttemptContext;

  try {
    return await database.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;

      const access = await lockAccess(tx, userId, storeId);
      const actor = authorize(action, userId, access);

      attempt = actor ?? deniedContext(access);

      // Nothing about the store is read before this point: a refused user learns neither its state nor whether
      // it exists.
      if (!actor) throw Refusal.denied();

      const before = await readStore(tx, storeId, "FOR UPDATE");

      if (!before) throw Refusal.failed("TARGET_NOT_FOUND");

      const { field } = definition;
      const other = field === "status" ? "kind" : "status";
      const from = before[field];

      if (from === to) throw Refusal.failed("INVALID_TRANSITION");

      stage = "operation";

      const store: LockedStore = Object.freeze({ id: before.id, status: before.status, kind: before.kind });
      const result = await request.operation(tx, { actor, store });

      stage = "verify";

      const after = await readStore(tx, storeId, "");

      if (
        !after ||
        after.createdAt !== before.createdAt ||
        after[field] !== to ||
        after[other] !== before[other]
      ) {
        // The operation did not do what the event would state. Rolled back, recorded as an internal error.
        logAudit("AUDIT_STATE_MISMATCH", { operationId, action });
        throw Refusal.failed("INTERNAL_ERROR");
      }

      stage = "audit";

      await tx.auditLog.create({
        data: {
          ...eventFields(operationId, action, userId, storeId, attempt),
          outcome: "SUCCEEDED",
          reasonCode: null,
          safeMetadata: buildSafeMetadata(action, "SUCCEEDED", { from, to }),
        },
      });

      stage = "commit";

      return result;
    }, TRANSACTION_OPTIONS);
  } catch (error) {
    const refusal = error instanceof Refusal ? error : null;
    const outcome = refusal?.outcome ?? "FAILED";
    const reasonCode = refusal?.code ?? failureReason(error, stage);

    await settleFailure({
      database,
      error,
      // Only an error raised after the transaction body finished can hide a commit.
      ambiguous: stage === "commit" && !refusal,
      event: {
        ...eventFields(operationId, action, userId, storeId, attempt),
        outcome,
        reasonCode,
        safeMetadata: buildSafeMetadata(action, outcome, { to }),
      },
    });

    throw refusal ? new AuditedOperationError(refusal.code) : error;
  }
}

/** The actor's memberships, locked against a concurrent change until the end of the transaction. */
async function lockAccess(tx: AuditTransaction, userId: string, storeId: string) {
  const platform = await tx.$queryRaw<{ role: string }[]>`
    SELECT "role"::text AS "role" FROM "PlatformMembership" WHERE "userId" = ${userId} FOR SHARE
  `;
  const store = await tx.$queryRaw<{ role: string }[]>`
    SELECT "role"::text AS "role" FROM "StoreMembership"
    WHERE "userId" = ${userId} AND "storeId" = ${storeId} FOR SHARE
  `;

  const platformRole = platform[0]?.role;
  const storeRole = store[0]?.role;

  return {
    platformRole: isOneOf(PlatformAccessRole, platformRole) ? platformRole : null,
    storeRole: isOneOf(StoreAccessRole, storeRole) ? storeRole : null,
  };
}

function authorize(
  action: AuditAction,
  userId: string,
  access: Awaited<ReturnType<typeof lockAccess>>,
): AuditActor | null {
  const { platformRoles, storePermission } = AUDIT_ACTIONS[action];

  if (access.platformRole && platformRoles.includes(access.platformRole)) {
    return Object.freeze({ type: "USER", userId, scope: "PLATFORM", role: access.platformRole });
  }

  if (access.storeRole && storePermission && hasStorePermission(access.storeRole, storePermission)) {
    return Object.freeze({ type: "USER", userId, scope: "STORE", role: access.storeRole });
  }

  return null;
}

function deniedContext(access: Awaited<ReturnType<typeof lockAccess>>): AttemptContext {
  if (access.platformRole) return { scope: "PLATFORM", role: access.platformRole };
  if (access.storeRole) return { scope: "STORE", role: access.storeRole };

  return { scope: "PLATFORM", role: null };
}

/** The store row, locked FOR UPDATE before the operation, read again (already locked) after it. */
async function readStore(
  tx: AuditTransaction,
  storeId: string,
  lock: "FOR UPDATE" | "",
): Promise<StoreRow | null> {
  const rows = lock
    ? await tx.$queryRaw<StoreRow[]>`
        SELECT "id", "status"::text AS "status", "kind"::text AS "kind", "createdAt"::text AS "createdAt"
        FROM "Store" WHERE "id" = ${storeId} FOR UPDATE
      `
    : await tx.$queryRaw<StoreRow[]>`
        SELECT "id", "status"::text AS "status", "kind"::text AS "kind", "createdAt"::text AS "createdAt"
        FROM "Store" WHERE "id" = ${storeId}
      `;

  return rows[0] ?? null;
}

function eventFields(
  operationId: string,
  action: AuditAction,
  userId: string,
  storeId: string,
  attempt: AttemptContext,
) {
  return {
    operationId,
    action,
    actorType: "USER" as const,
    actorScope: attempt.scope,
    actorUserId: userId,
    actorRole: attempt.role,
    actorSellerId: null,
    storeId,
    entityType: AUDIT_ACTIONS[action].entityType,
    entityId: storeId,
  };
}

function failureReason(error: unknown, stage: Stage): FailedReasonCode {
  if (stage === "audit") return "AUDIT_WRITE_FAILED";
  if (stage === "commit") return "COMMIT_FAILED";

  if (
    error instanceof AuditedOperationError &&
    (OPERATION_REASON_CODES as readonly string[]).includes(error.code)
  ) {
    return error.code as (typeof OPERATION_REASON_CODES)[number];
  }

  if (prismaErrorCode(error) === "P2028") return "TIMEOUT";

  return "INTERNAL_ERROR";
}

type FailureEvent = ReturnType<typeof eventFields> & {
  outcome: "DENIED" | "FAILED";
  reasonCode: AuditReasonCode;
  safeMetadata: AuditSafeMetadata;
};

/**
 * Write the DENIED or FAILED event after the rollback. Returns when the failure is settled (recorded, or
 * recording failed on a failure that certainly did not commit); throws AuditOutcomeError when the operation
 * turns out to have committed or its outcome cannot be established. Never retries the operation.
 */
async function settleFailure({
  database,
  error,
  ambiguous,
  event,
}: {
  database: AuditDatabase;
  error: unknown;
  ambiguous: boolean;
  event: FailureEvent;
}) {
  const { operationId, action, reasonCode } = event;

  try {
    await database.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
      await tx.auditLog.create({ data: event });
    }, TRANSACTION_OPTIONS);

    return;
  } catch (recordError) {
    if (isOperationIdConflict(recordError)) {
      const existing = await database.auditLog
        .findUnique({ where: { operationId } })
        .catch(() => null);

      if (
        existing &&
        existing.action === event.action &&
        existing.actorType === "USER" &&
        existing.actorUserId === event.actorUserId &&
        existing.entityType === event.entityType &&
        existing.entityId === event.entityId &&
        existing.storeId === event.storeId
      ) {
        if (existing.outcome === "SUCCEEDED") {
          logAudit("AUDIT_COMMITTED_AFTER_ERROR", { operationId, action, reasonCode });
          throw new AuditOutcomeError("OPERATION_COMMITTED_AFTER_ERROR", operationId, { cause: error });
        }

        // The failure is already on record; it does not mean the operation succeeded.
        return;
      }

      logAudit("AUDIT_OUTCOME_UNKNOWN", { operationId, action, reasonCode });
      throw new AuditOutcomeError("OUTCOME_UNKNOWN", operationId, { cause: error });
    }

    if (ambiguous) {
      logAudit("AUDIT_OUTCOME_UNKNOWN", { operationId, action, reasonCode });
      throw new AuditOutcomeError("OUTCOME_UNKNOWN", operationId, { cause: error });
    }

    // The operation certainly rolled back; only its failure event is missing.
    logAudit("AUDIT_FAILURE_RECORD_FAILED", { operationId, action, reasonCode });
  }
}

/** A unique violation of AuditLog.operationId, and of nothing else. */
export function isOperationIdConflict(error: unknown) {
  if (prismaErrorCode(error) !== "P2002") return false;

  const cause = (error as { meta?: { driverAdapterError?: { cause?: unknown } } }).meta
    ?.driverAdapterError?.cause as
    | { constraint?: { index?: string; fields?: string[] } }
    | undefined;
  const constraint = cause?.constraint;

  return (
    constraint?.index === "AuditLog_operationId_key" ||
    (constraint?.index === undefined &&
      constraint?.fields?.length === 1 &&
      constraint.fields[0].replaceAll('"', "") === "operationId")
  );
}

function prismaErrorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error
    ? (error as { code: unknown }).code
    : undefined;
}

function isOneOf<T extends Record<string, string>>(values: T, value: unknown): value is T[keyof T] {
  return typeof value === "string" && Object.values(values).includes(value);
}

/** Structured server log with safe fields only: never an error message, a stack or user input. */
function logAudit(
  event: string,
  fields: { operationId: string; action: AuditAction; reasonCode?: AuditReasonCode },
) {
  console.error(`[audit] ${event}`, fields);
}
