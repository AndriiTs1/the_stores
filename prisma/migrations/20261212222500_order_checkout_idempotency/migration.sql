-- Backward-compatible checkout idempotency.
-- Historical orders retain NULL checkout fields.

ALTER TABLE "Order"
    ADD COLUMN "checkoutKey" TEXT,
    ADD COLUMN "checkoutFingerprint" TEXT,
    ADD COLUMN "paymentExpiresAt" TIMESTAMP(3),
    ADD COLUMN "paymentOrigin" TEXT;

CREATE UNIQUE INDEX "Order_storeId_checkoutKey_key"
    ON "Order"("storeId", "checkoutKey");
