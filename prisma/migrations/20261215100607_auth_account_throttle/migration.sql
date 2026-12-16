BEGIN;

CREATE TABLE "AuthThrottle" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthThrottle_pkey"
        PRIMARY KEY ("key"),

    CONSTRAINT "AuthThrottle_count_positive"
        CHECK ("count" > 0)
);

CREATE INDEX "AuthThrottle_expiresAt_idx"
    ON "AuthThrottle"("expiresAt");

COMMIT;
