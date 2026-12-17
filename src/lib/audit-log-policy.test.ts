import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AuditAction,
  PlatformAccessRole,
  StoreKind,
  StoreStatus,
} from "@/generated/prisma/enums";
import {
  AUDIT_ACTIONS,
  AUDIT_REASON_CODES,
  AuditedOperationError,
  DENIED_REASON_CODES,
  FAILED_REASON_CODES,
  isAuditReasonFor,
  AuditOutcomeError,
  buildSafeMetadata,
  isAuditId,
  OPERATION_REASON_CODES,
  SAFE_METADATA_MAX_BYTES,
  safeMetadataByteLength,
} from "./audit-log-policy";

const MIGRATION = readFileSync(
  new URL("../../prisma/migrations/20261217084517_audit_log/migration.sql", import.meta.url),
  "utf8",
);

describe("audit action registry", () => {
  it("defines every AuditAction of the schema and nothing else", () => {
    expect(Object.keys(AUDIT_ACTIONS).sort()).toEqual(Object.values(AuditAction).sort());
  });

  it("takes the metadata values from the Prisma enum the action changes", () => {
    expect(AUDIT_ACTIONS.STORE_STATUS_CHANGE.values).toEqual(Object.values(StoreStatus));
    expect(AUDIT_ACTIONS.STORE_KIND_CHANGE.values).toEqual(Object.values(StoreKind));
  });

  it("names the Store column each action changes", () => {
    expect(AUDIT_ACTIONS.STORE_STATUS_CHANGE.field).toBe("status");
    expect(AUDIT_ACTIONS.STORE_KIND_CHANGE.field).toBe("kind");
  });

  it("is fail-closed: platform OWNER and ADMIN only, no store permission", () => {
    for (const definition of Object.values(AUDIT_ACTIONS)) {
      expect(definition.entityType).toBe("STORE");
      expect(definition.storePermission).toBeNull();
      expect([...definition.platformRoles].sort()).toEqual(Object.values(PlatformAccessRole).sort());
    }
  });

  it("has a metadata CHECK for every action in the migration", () => {
    expect(MIGRATION).toContain(`"action" <> 'STORE_STATUS_CHANGE' OR`);
    expect(MIGRATION).toContain(`"action" <> 'STORE_KIND_CHANGE' OR`);
    expect(MIGRATION).toContain(`enum_range(NULL::"StoreStatus")`);
    expect(MIGRATION).toContain(`enum_range(NULL::"StoreKind")`);
  });
});

describe("audit reason codes", () => {
  it("are the agreed codes: FORBIDDEN for a denial, the failure codes for a failure", () => {
    expect(DENIED_REASON_CODES).toEqual(["FORBIDDEN"]);
    expect(FAILED_REASON_CODES).toEqual([
      "TARGET_NOT_FOUND",
      "INVALID_TRANSITION",
      "CONFLICT",
      "AUDIT_WRITE_FAILED",
      "COMMIT_FAILED",
      "TIMEOUT",
      "INTERNAL_ERROR",
    ]);
    expect(AUDIT_REASON_CODES).toEqual([...DENIED_REASON_CODES, ...FAILED_REASON_CODES]);
  });

  it("are exactly the codes of the reason_code CHECK, which fit the column", () => {
    const check = MIGRATION.match(/"AuditLog_reason_code_check" CHECK \(\(\n {2}"reasonCode" IS NULL OR "reasonCode" IN \(([^)]*)\)/);
    const sqlCodes = [...(check?.[1] ?? "").matchAll(/'([A-Z_]+)'/g)].map((match) => match[1]);

    expect(sqlCodes).toEqual([...AUDIT_REASON_CODES]);
    expect(MIGRATION).toContain(`"reasonCode" VARCHAR(64)`);
    for (const code of AUDIT_REASON_CODES) expect(code.length).toBeLessThanOrEqual(64);
  });

  it("pair with the outcome as the reason_presence and reason_outcome CHECKs do", () => {
    expect(MIGRATION).toContain(`("outcome" = 'SUCCEEDED') = ("reasonCode" IS NULL)`);
    expect(MIGRATION).toContain(`("outcome" = 'DENIED') = ("reasonCode" IS NOT DISTINCT FROM 'FORBIDDEN')`);

    expect(isAuditReasonFor("SUCCEEDED", null)).toBe(true);
    expect(isAuditReasonFor("DENIED", "FORBIDDEN")).toBe(true);
    for (const code of FAILED_REASON_CODES) expect(isAuditReasonFor("FAILED", code)).toBe(true);
  });

  it.each([
    ["SUCCEEDED", "FORBIDDEN"],
    ["SUCCEEDED", "INTERNAL_ERROR"],
    ["SUCCEEDED", undefined],
    ["DENIED", null],
    ["DENIED", "INTERNAL_ERROR"],
    ["DENIED", "forbidden"],
    ["FAILED", null],
    ["FAILED", "FORBIDDEN"],
    ["FAILED", "UNKNOWN_REASON"],
    ["FAILED", "INTERNAL_ERROR "],
    ["FAILED", ""],
    ["UNKNOWN", "INTERNAL_ERROR"],
  ])("rejects outcome %s with reason %s", (outcome, reasonCode) => {
    expect(isAuditReasonFor(outcome, reasonCode)).toBe(false);
  });

  it("lets an operation give only INVALID_TRANSITION and CONFLICT", () => {
    expect(OPERATION_REASON_CODES).toEqual(["INVALID_TRANSITION", "CONFLICT"]);

    for (const code of OPERATION_REASON_CODES) expect(FAILED_REASON_CODES).toContain(code);
  });

  it("errors carry only the code", () => {
    const error = new AuditedOperationError("CONFLICT");
    const cause = new Error("secret");
    const outcome = new AuditOutcomeError("OUTCOME_UNKNOWN", "op-1", { cause });

    expect(error.message).toBe("CONFLICT");
    expect(outcome.message).toBe("OUTCOME_UNKNOWN");
    expect(outcome.operationId).toBe("op-1");
    expect(outcome.cause).toBe(cause);
  });
});

describe("audit identifiers", () => {
  it("accepts plain ids up to 64 characters, like the ids_format CHECK", () => {
    expect(MIGRATION).toContain(`'^[A-Za-z0-9_-]{1,64}$'`);

    for (const id of ["cmigq0x2a0000abcd1234efgh", "out2-synthetic-0b9f-a", "A_b-9", "x".repeat(64)]) {
      expect(isAuditId(id)).toBe(true);
    }
  });

  it("rejects free text, empty and overlong values and non-strings", () => {
    for (const id of ["", " ", "a b", "a@b.ch", "a/b", "ä", "x".repeat(65), "id\n", null, undefined, 1, {}]) {
      expect(isAuditId(id)).toBe(false);
    }
  });
});

describe("safeMetadata", () => {
  it("records from and to of a success", () => {
    expect(buildSafeMetadata("STORE_STATUS_CHANGE", "SUCCEEDED", { from: "DRAFT", to: "READY" }))
      .toEqual({ from: "DRAFT", to: "READY" });
    expect(buildSafeMetadata("STORE_KIND_CHANGE", "SUCCEEDED", { from: "DEMO", to: "COMMERCIAL" }))
      .toEqual({ from: "DEMO", to: "COMMERCIAL" });
  });

  it("records only the intended value of a denial or failure", () => {
    expect(buildSafeMetadata("STORE_STATUS_CHANGE", "DENIED", { to: "ACTIVE" })).toEqual({ to: "ACTIVE" });
    expect(buildSafeMetadata("STORE_STATUS_CHANGE", "FAILED", { to: "ACTIVE" })).toEqual({ to: "ACTIVE" });
  });

  it("requires from on a success, and a real change", () => {
    expect(() => buildSafeMetadata("STORE_STATUS_CHANGE", "SUCCEEDED", { to: "READY" }))
      .toThrow("AUDIT_METADATA_INVALID");
    expect(() => buildSafeMetadata("STORE_STATUS_CHANGE", "SUCCEEDED", { from: "READY", to: "READY" }))
      .toThrow("AUDIT_METADATA_INVALID");
  });

  it("rejects values outside the action's enum, including the other action's", () => {
    for (const to of ["LIVE", "draft", "", "DEMO"]) {
      expect(() => buildSafeMetadata("STORE_STATUS_CHANGE", "FAILED", { to })).toThrow();
    }

    expect(() => buildSafeMetadata("STORE_KIND_CHANGE", "FAILED", { to: "READY" })).toThrow();
    expect(() => buildSafeMetadata("STORE_KIND_CHANGE", "SUCCEEDED", { from: "PARTNER", to: "DEMO" }))
      .toThrow();
  });

  it("rejects other types, nested objects and null", () => {
    for (const to of [1, true, null, undefined, ["READY"], { value: "READY" }]) {
      expect(() => buildSafeMetadata("STORE_STATUS_CHANGE", "FAILED", { to })).toThrow();
    }

    expect(() => buildSafeMetadata("STORE_STATUS_CHANGE", "FAILED", { from: null, to: "READY" })).toThrow();
  });

  it("rejects any additional key, sensitive or not", () => {
    for (const key of ["note", "reason", "email", "password", "token", "message", "__proto__x"]) {
      expect(() =>
        buildSafeMetadata("STORE_STATUS_CHANGE", "FAILED", { to: "READY", [key]: "x" } as never),
      ).toThrow();
    }
  });

  it("returns a fresh object with only from and to", () => {
    const input = { from: "DRAFT", to: "READY" } as const;
    const metadata = buildSafeMetadata("STORE_STATUS_CHANGE", "SUCCEEDED", input);

    expect(metadata).not.toBe(input);
    expect(Object.keys(metadata)).toEqual(["from", "to"]);
  });
});

describe("safeMetadata size", () => {
  it("measures the jsonb text form PostgreSQL checks", () => {
    // octet_length('{"from":"DRAFT","to":"READY"}'::jsonb::text) = 32: {"to": "READY", "from": "DRAFT"}
    expect(safeMetadataByteLength({ from: "DRAFT", to: "READY" })).toBe(32);
    // {"to": "READY"}
    expect(safeMetadataByteLength({ to: "READY" })).toBe(15);
    expect(safeMetadataByteLength({})).toBe(2);
  });

  it("does not depend on key order and counts UTF-8 bytes", () => {
    expect(safeMetadataByteLength({ to: "READY", from: "DRAFT" }))
      .toBe(safeMetadataByteLength({ from: "DRAFT", to: "READY" }));
    expect(safeMetadataByteLength({ to: "ä" })).toBe(safeMetadataByteLength({ to: "a" }) + 1);
  });

  it("keeps every allowed metadata far below the 2048-byte limit of the migration", () => {
    expect(SAFE_METADATA_MAX_BYTES).toBe(2048);
    expect(MIGRATION).toContain(`octet_length("safeMetadata"::text) <= 2048`);

    for (const definition of Object.values(AUDIT_ACTIONS)) {
      for (const from of definition.values) {
        for (const to of definition.values) {
          expect(safeMetadataByteLength({ from, to })).toBeLessThan(SAFE_METADATA_MAX_BYTES);
        }
      }
    }
  });
});
