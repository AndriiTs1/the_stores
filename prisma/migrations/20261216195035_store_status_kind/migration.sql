-- OUT-1: store lifecycle and kind. Additive only.
-- Existing rows take the fail-closed defaults (DRAFT, DEMO); no code reads these columns yet.
-- Activation of existing stores is a separate, audited step per environment (OUT-4).
BEGIN;

-- Fail fast instead of queueing behind a long-running query on "Store".
SET LOCAL lock_timeout = '5s';

-- CreateEnum
CREATE TYPE "StoreStatus" AS ENUM ('DRAFT', 'READY', 'ACTIVE', 'PAUSED', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "StoreKind" AS ENUM ('DEMO', 'COMMERCIAL');

-- AlterTable
ALTER TABLE "Store" ADD COLUMN     "kind" "StoreKind" NOT NULL DEFAULT 'DEMO',
ADD COLUMN     "status" "StoreStatus" NOT NULL DEFAULT 'DRAFT';

COMMIT;
