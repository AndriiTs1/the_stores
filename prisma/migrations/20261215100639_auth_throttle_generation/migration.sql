BEGIN;

ALTER TABLE "AuthThrottle"
ADD COLUMN "generation" UUID;

UPDATE "AuthThrottle"
SET "generation" = gen_random_uuid()
WHERE "generation" IS NULL;

ALTER TABLE "AuthThrottle"
ALTER COLUMN "generation" SET NOT NULL;

COMMIT;
