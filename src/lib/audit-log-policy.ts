import { z } from "zod";
import {
  StoreKind,
  StoreStatus,
  type AuditAction,
  type PlatformAccessRole,
} from "@/generated/prisma/enums";
import type { StorePermission } from "./store-role-policy";

/**
 * Rules of the critical operation audit history (docs/outlet/03-data-model.md §04 AuditLog, ROAD-FOUND-13).
 * Pure: no database. The same rules are enforced again by the CHECK constraints of the migration
 * 20261217084517_audit_log; the two must stay in step.
 */

/** A plain identifier: what the ids_format CHECK accepts. Never free text. */
const AUDIT_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function isAuditId(value: unknown): value is string {
  return typeof value === "string" && AUDIT_ID.test(value);
}

/** The only reason a denial carries. */
export const DENIED_REASON_CODES = ["FORBIDDEN"] as const;

/** The only reasons a failure may carry. A failure never records its error message. */
export const FAILED_REASON_CODES = [
  "TARGET_NOT_FOUND",
  "INVALID_TRANSITION",
  "CONFLICT",
  "AUDIT_WRITE_FAILED",
  "COMMIT_FAILED",
  "TIMEOUT",
  "INTERNAL_ERROR",
] as const;

/** Every reason code (the reason_code CHECK). A success carries none. */
export const AUDIT_REASON_CODES = [...DENIED_REASON_CODES, ...FAILED_REASON_CODES] as const;

export type AuditReasonCode = (typeof AUDIT_REASON_CODES)[number];

export type FailedReasonCode = (typeof FAILED_REASON_CODES)[number];

/**
 * Whether an outcome may carry a reason (the reason_presence, reason_code and reason_outcome CHECKs): SUCCEEDED
 * none, DENIED only FORBIDDEN, FAILED one of the failure reasons.
 */
export function isAuditReasonFor(outcome: string, reasonCode: unknown): boolean {
  if (outcome === "SUCCEEDED") return reasonCode === null;
  if (outcome === "DENIED") return (DENIED_REASON_CODES as readonly unknown[]).includes(reasonCode);
  if (outcome === "FAILED") return (FAILED_REASON_CODES as readonly unknown[]).includes(reasonCode);

  return false;
}

/** The reasons an audited operation itself may give; anything else it throws is recorded as INTERNAL_ERROR. */
export const OPERATION_REASON_CODES = ["INVALID_TRANSITION", "CONFLICT"] as const;

export type OperationReasonCode = (typeof OPERATION_REASON_CODES)[number];

/**
 * A safe, coded refusal. Thrown by an audited operation (INVALID_TRANSITION, CONFLICT) and by the audit service
 * for a denial or a missing target.
 */
export class AuditedOperationError extends Error {
  override name = "AuditedOperationError";

  constructor(readonly code: AuditReasonCode) {
    super(code);
  }
}

/**
 * The business result could not be settled as a plain failure.
 * OPERATION_COMMITTED_AFTER_ERROR: the operation did commit (its SUCCEEDED event exists) although an error was
 * raised after the commit was sent. OUTCOME_UNKNOWN: whether it committed could not be established.
 * The original error is the cause; nothing is retried.
 */
export class AuditOutcomeError extends Error {
  override name = "AuditOutcomeError";

  constructor(
    readonly code: "OPERATION_COMMITTED_AFTER_ERROR" | "OUTCOME_UNKNOWN",
    readonly operationId: string,
    options: { cause: unknown },
  ) {
    super(code, options);
  }
}

/** The values an action moves between, by action. */
export type AuditActionValue<A extends AuditAction> =
  A extends "STORE_STATUS_CHANGE" ? StoreStatus : StoreKind;

type AuditActionDefinition = {
  entityType: "STORE";
  /** The Store column the action changes. The audit service reads "from" from it and checks "to" against it. */
  field: "status" | "kind";
  /** The values of the metadata "from" and "to": the Prisma enum the action changes. */
  values: readonly [string, ...string[]];
  /** Platform roles allowed, as in requirePlatformRole(). */
  platformRoles: readonly PlatformAccessRole[];
  /** Store permission allowed (store-role-policy.ts), or none: store members are then refused. */
  storePermission: StorePermission | null;
};

/**
 * Every audited action. Fail-closed: only platform OWNER and ADMIN until OUT-3 decides which store-level
 * transitions a store permission allows.
 */
export const AUDIT_ACTIONS: Record<AuditAction, AuditActionDefinition> = {
  STORE_STATUS_CHANGE: {
    entityType: "STORE",
    field: "status",
    values: enumValues(StoreStatus),
    platformRoles: ["OWNER", "ADMIN"],
    storePermission: null,
  },
  STORE_KIND_CHANGE: {
    entityType: "STORE",
    field: "kind",
    values: enumValues(StoreKind),
    platformRoles: ["OWNER", "ADMIN"],
    storePermission: null,
  },
};

function enumValues(values: Record<string, string>) {
  return Object.values(values) as [string, ...string[]];
}

export type AuditSafeMetadata = { from?: string; to: string };

/** Size limit of safeMetadata, in bytes of its jsonb text form (the metadata_shape CHECK). */
export const SAFE_METADATA_MAX_BYTES = 2048;

/**
 * Bytes of a flat object of strings as PostgreSQL prints it as jsonb text: the compact JSON plus one space after
 * each ":" and each "," ({"to": "READY"}). Key order does not change the length.
 */
export function safeMetadataByteLength(metadata: Readonly<Record<string, string>>) {
  const keys = Object.keys(metadata).length;
  const compact = new TextEncoder().encode(JSON.stringify(metadata)).length;

  return keys === 0 ? compact : compact + 2 * keys - 1;
}

/**
 * The only metadata an event may carry: { to } and, when known, { from }, both values of the action's enum. A
 * success names both and they differ. Throws on anything else; returns a fresh object with only those keys.
 */
export function buildSafeMetadata(
  action: AuditAction,
  outcome: "SUCCEEDED" | "DENIED" | "FAILED",
  input: { from?: unknown; to: unknown },
): AuditSafeMetadata {
  const value = z.enum(AUDIT_ACTIONS[action].values);
  const parsed = z
    .object({ from: value.optional(), to: value })
    .strict()
    .parse(input);

  if (outcome === "SUCCEEDED" && (parsed.from === undefined || parsed.from === parsed.to)) {
    throw new Error("AUDIT_METADATA_INVALID");
  }

  const metadata: AuditSafeMetadata = parsed.from === undefined
    ? { to: parsed.to }
    : { from: parsed.from, to: parsed.to };

  if (safeMetadataByteLength(metadata) > SAFE_METADATA_MAX_BYTES) {
    throw new Error("AUDIT_METADATA_TOO_LARGE");
  }

  return metadata;
}
