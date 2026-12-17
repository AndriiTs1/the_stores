-- OUT-2 / ROAD-FOUND-13: critical operation audit history. Additive only: a new table, nothing existing changes.
-- Generated offline with `prisma migrate diff`, then hand-edited: the CHECK constraints and triggers below are not
-- managed by Prisma, so they never show up as drift (and no drift is no proof that they exist: verify them in
-- pg_constraint and pg_trigger).
--
-- Every CHECK is written as `(...) IS TRUE`: a CHECK whose expression is NULL passes in PostgreSQL, so UNKNOWN
-- has to count as a violation.
--
-- Append-only against the application, not against the table owner: the owner can still disable or drop the
-- triggers. A runtime role without UPDATE, DELETE and TRUNCATE on "AuditLog" is required before commercial launch.
BEGIN;

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('STORE_STATUS_CHANGE', 'STORE_KIND_CHANGE');

-- CreateEnum
CREATE TYPE "AuditOutcome" AS ENUM ('SUCCEEDED', 'DENIED', 'FAILED');

-- CreateEnum
CREATE TYPE "AuditActorType" AS ENUM ('USER', 'SYSTEM');

-- CreateEnum
CREATE TYPE "AuditActorScope" AS ENUM ('PLATFORM', 'STORE', 'SELLER', 'SYSTEM');

-- CreateEnum
CREATE TYPE "AuditEntityType" AS ENUM ('STORE');

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "operationId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "action" "AuditAction" NOT NULL,
    "outcome" "AuditOutcome" NOT NULL,
    "reasonCode" VARCHAR(64),
    "actorType" "AuditActorType" NOT NULL,
    "actorScope" "AuditActorScope" NOT NULL,
    "actorUserId" VARCHAR(64),
    "actorRole" VARCHAR(16),
    "actorSellerId" VARCHAR(64),
    "storeId" VARCHAR(64),
    "entityType" "AuditEntityType" NOT NULL,
    "entityId" VARCHAR(64) NOT NULL,
    "safeMetadata" JSONB,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AuditLog_operationId_key" ON "AuditLog"("operationId");

-- CreateIndex
CREATE INDEX "AuditLog_storeId_createdAt_idx" ON "AuditLog"("storeId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_createdAt_idx" ON "AuditLog"("entityType", "entityId", "createdAt");

-- Actor: a USER names a user, SYSTEM never does.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actor_user_check" CHECK ((
  ("actorType" = 'USER') = ("actorUserId" IS NOT NULL)
) IS TRUE);

-- Actor: a USER acts in a user scope, SYSTEM only in SYSTEM.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actor_scope_check" CHECK ((
  ("actorType" = 'USER' AND "actorScope" IN ('PLATFORM', 'STORE', 'SELLER'))
  OR ("actorType" = 'SYSTEM' AND "actorScope" = 'SYSTEM')
) IS TRUE);

-- Actor: SYSTEM carries no user context.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actor_system_check" CHECK ((
  "actorType" <> 'SYSTEM' OR ("actorRole" IS NULL AND "actorSellerId" IS NULL)
) IS TRUE);

-- Actor: the role belongs to its scope (the role enums of the memberships). A success always names the role; a
-- denial or failure may not, when no membership exists or authorization did not finish.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actor_role_check" CHECK ((
  CASE
    WHEN "actorRole" IS NULL THEN "actorType" = 'SYSTEM' OR "outcome" <> 'SUCCEEDED'
    WHEN "actorScope" = 'PLATFORM' THEN "actorRole" = ANY (enum_range(NULL::"PlatformAccessRole")::text[])
    WHEN "actorScope" = 'STORE' THEN "actorRole" = ANY (enum_range(NULL::"StoreAccessRole")::text[])
    WHEN "actorScope" = 'SELLER' THEN "actorRole" = ANY (enum_range(NULL::"SellerAccessRole")::text[])
    ELSE false
  END
) IS TRUE);

-- Tenant: STORE and SELLER scopes name their store; SELLER also its seller, and only SELLER does.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_tenant_store_check" CHECK ((
  "actorScope" NOT IN ('STORE', 'SELLER') OR "storeId" IS NOT NULL
) IS TRUE);

ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_tenant_seller_check" CHECK ((
  ("actorScope" = 'SELLER') = ("actorSellerId" IS NOT NULL)
) IS TRUE);

-- Entity: a STORE event is about the store it names.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_entity_store_check" CHECK ((
  "entityType" <> 'STORE' OR ("storeId" IS NOT NULL AND "entityId" = "storeId")
) IS TRUE);

-- Reason: none on a success, FORBIDDEN on a denial and only there, a known failure code on a failure. The codes
-- are those of audit-log-policy.ts (DENIED_REASON_CODES, FAILED_REASON_CODES); the two lists must stay in step.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_reason_presence_check" CHECK ((
  ("outcome" = 'SUCCEEDED') = ("reasonCode" IS NULL)
) IS TRUE);

ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_reason_code_check" CHECK ((
  "reasonCode" IS NULL OR "reasonCode" IN (
    'FORBIDDEN',
    'TARGET_NOT_FOUND',
    'INVALID_TRANSITION',
    'CONFLICT',
    'AUDIT_WRITE_FAILED',
    'COMMIT_FAILED',
    'TIMEOUT',
    'INTERNAL_ERROR'
  )
) IS TRUE);

ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_reason_outcome_check" CHECK ((
  ("outcome" = 'DENIED') = ("reasonCode" IS NOT DISTINCT FROM 'FORBIDDEN')
) IS TRUE);

-- Identifiers: plain ids only, never free text.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_ids_format_check" CHECK ((
  "entityId" ~ '^[A-Za-z0-9_-]{1,64}$'
  AND ("storeId" IS NULL OR "storeId" ~ '^[A-Za-z0-9_-]{1,64}$')
  AND ("actorUserId" IS NULL OR "actorUserId" ~ '^[A-Za-z0-9_-]{1,64}$')
  AND ("actorSellerId" IS NULL OR "actorSellerId" ~ '^[A-Za-z0-9_-]{1,64}$')
) IS TRUE);

-- Metadata: an object of at most 2048 bytes in its jsonb text form (the measure TypeScript reproduces).
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_metadata_shape_check" CHECK ((
  "safeMetadata" IS NULL
  OR (jsonb_typeof("safeMetadata") = 'object' AND octet_length("safeMetadata"::text) <= 2048)
) IS TRUE);

-- Metadata of a store status change: exactly { "to" } or { "from", "to" }, both StoreStatus values; a success
-- has both and they differ.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_metadata_store_status_check" CHECK ((
  "action" <> 'STORE_STATUS_CHANGE' OR (
    jsonb_typeof("safeMetadata") = 'object'
    AND ("safeMetadata" - 'from' - 'to') = '{}'::jsonb
    AND jsonb_typeof("safeMetadata" -> 'to') = 'string'
    AND ("safeMetadata" ->> 'to') = ANY (enum_range(NULL::"StoreStatus")::text[])
    AND CASE
      WHEN "safeMetadata" ? 'from' THEN
        jsonb_typeof("safeMetadata" -> 'from') = 'string'
        AND ("safeMetadata" ->> 'from') = ANY (enum_range(NULL::"StoreStatus")::text[])
      ELSE "outcome" <> 'SUCCEEDED'
    END
    AND ("outcome" <> 'SUCCEEDED' OR ("safeMetadata" ->> 'from') <> ("safeMetadata" ->> 'to'))
  )
) IS TRUE);

-- Metadata of a store kind change: the same shape with StoreKind values.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_metadata_store_kind_check" CHECK ((
  "action" <> 'STORE_KIND_CHANGE' OR (
    jsonb_typeof("safeMetadata") = 'object'
    AND ("safeMetadata" - 'from' - 'to') = '{}'::jsonb
    AND jsonb_typeof("safeMetadata" -> 'to') = 'string'
    AND ("safeMetadata" ->> 'to') = ANY (enum_range(NULL::"StoreKind")::text[])
    AND CASE
      WHEN "safeMetadata" ? 'from' THEN
        jsonb_typeof("safeMetadata" -> 'from') = 'string'
        AND ("safeMetadata" ->> 'from') = ANY (enum_range(NULL::"StoreKind")::text[])
      ELSE "outcome" <> 'SUCCEEDED'
    END
    AND ("outcome" <> 'SUCCEEDED' OR ("safeMetadata" ->> 'from') <> ("safeMetadata" ->> 'to'))
  )
) IS TRUE);

-- The event time is the database's, whatever the client sends.
CREATE FUNCTION "audit_log_set_created_at"() RETURNS trigger AS $$
BEGIN
  NEW."createdAt" := now();
  RETURN NEW;
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "audit_log_set_created_at"
  BEFORE INSERT ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION "audit_log_set_created_at"();

-- Append-only: no update, delete or truncate.
CREATE FUNCTION "audit_log_append_only"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only: % refused', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END $$ LANGUAGE plpgsql;
CREATE TRIGGER "audit_log_no_update_delete"
  BEFORE UPDATE OR DELETE ON "AuditLog"
  FOR EACH ROW EXECUTE FUNCTION "audit_log_append_only"();
CREATE TRIGGER "audit_log_no_truncate"
  BEFORE TRUNCATE ON "AuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION "audit_log_append_only"();

COMMIT;
