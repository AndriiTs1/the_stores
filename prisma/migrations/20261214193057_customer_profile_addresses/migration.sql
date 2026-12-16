BEGIN;

-- Create platform-wide customer profile.
CREATE TABLE "CustomerProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "salutation" TEXT,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerProfile_pkey" PRIMARY KEY ("id")
);

-- Create customer address book.
CREATE TABLE "CustomerAddress" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "zip" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "addressDetails" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomerAddress_pkey" PRIMARY KEY ("id")
);

-- One profile per authenticated user.
CREATE UNIQUE INDEX "CustomerProfile_userId_key"
ON "CustomerProfile"("userId");

-- Address ownership lookup.
CREATE INDEX "CustomerAddress_profileId_idx"
ON "CustomerAddress"("profileId");

-- Profile ownership.
ALTER TABLE "CustomerProfile"
ADD CONSTRAINT "CustomerProfile_userId_fkey"
FOREIGN KEY ("userId")
REFERENCES "user"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- Address ownership.
ALTER TABLE "CustomerAddress"
ADD CONSTRAINT "CustomerAddress_profileId_fkey"
FOREIGN KEY ("profileId")
REFERENCES "CustomerProfile"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

-- At most one default address per profile.
CREATE UNIQUE INDEX "CustomerAddress_one_default_per_profile"
ON "CustomerAddress" ("profileId")
WHERE "isDefault" = true;

COMMIT;
