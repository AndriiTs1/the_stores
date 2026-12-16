import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

export const AUTH_THROTTLE_CLEANUP_BATCH = 500;

export async function cleanupExpiredAuthThrottles(
  client: Pick<Prisma.TransactionClient, "$executeRaw"> = db,
): Promise<number> {
  return client.$executeRaw`
    WITH expired AS (
      SELECT "key"
      FROM "AuthThrottle"
      WHERE "expiresAt" <=
        timezone('UTC', statement_timestamp())
      ORDER BY "expiresAt", "key"
      LIMIT ${AUTH_THROTTLE_CLEANUP_BATCH}
      FOR UPDATE SKIP LOCKED
    )
    DELETE FROM "AuthThrottle" AS throttle
    USING expired
    WHERE throttle."key" = expired."key"
      AND throttle."expiresAt" <=
        timezone('UTC', statement_timestamp())
  `;
}
