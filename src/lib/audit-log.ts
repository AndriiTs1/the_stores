import "server-only";

import type { AuditAction } from "@/generated/prisma/enums";
import {
  executeAuditedStoreOperation,
  type AuditedStoreOperationRequest,
} from "./audit-log-core";
import { getCurrentUser } from "./authorization";
import { db } from "./db";

export {
  AuditedOperationError,
  AuditOutcomeError,
} from "./audit-log-policy";
export type {
  AuditActor,
  AuditedStoreOperationRequest,
  AuditTransaction,
  LockedStore,
} from "./audit-log-core";

/**
 * Run a critical store operation with its audit event (docs/outlet/03-data-model.md §04 AuditLog). The actor is
 * always the signed-in user of this request, authorized inside the transaction; the caller cannot name one.
 * Without a session nothing is recorded: there is no trusted identity to attribute the attempt to.
 */
export async function auditedStoreOperation<A extends AuditAction, R>(
  request: AuditedStoreOperationRequest<A, R>,
): Promise<R> {
  const user = await getCurrentUser();

  if (!user) {
    console.warn("[audit] AUDIT_UNAUTHENTICATED", { action: request.action });
    throw new Error("UNAUTHORIZED");
  }

  return executeAuditedStoreOperation(db, user.id, request);
}
