import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { createAuthThrottleKey } from "./auth-throttle-key";

export const AUTH_ACCOUNT_THROTTLE = {
  maxAttempts: 10,
  windowSeconds: 15 * 60,
} as const;

export type AuthThrottleSnapshot = Readonly<{
  count: number;
  expiresAt: Date;
  generation: string;
}>;

export type AuthThrottleResult =
  | {
      allowed: true;
      snapshot: AuthThrottleSnapshot;
    }
  | {
      allowed: false;
    };

export async function consumeAuthAccountAttempt(
  email: string,
): Promise<AuthThrottleResult> {
  const key = createAuthThrottleKey(email);
  const generation = randomUUID();

  const { maxAttempts, windowSeconds } =
    AUTH_ACCOUNT_THROTTLE;

  const rows = await db.$queryRaw<AuthThrottleSnapshot[]>`
    INSERT INTO "AuthThrottle" (
      "key",
      "count",
      "expiresAt",
      "generation"
    )
    VALUES (
      ${key},
      1,
      timezone('UTC', statement_timestamp())
        + make_interval(
          secs => ${windowSeconds}::double precision
        ),
      ${generation}::uuid
    )
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "AuthThrottle"."expiresAt" <=
          timezone('UTC', statement_timestamp())
        THEN 1
        ELSE "AuthThrottle"."count" + 1
      END,
      "expiresAt" = CASE
        WHEN "AuthThrottle"."expiresAt" <=
          timezone('UTC', statement_timestamp())
        THEN timezone('UTC', statement_timestamp())
          + make_interval(
            secs => ${windowSeconds}::double precision
          )
        ELSE "AuthThrottle"."expiresAt"
      END,
      "generation" = CASE
        WHEN "AuthThrottle"."expiresAt" <=
          timezone('UTC', statement_timestamp())
        THEN EXCLUDED."generation"
        ELSE "AuthThrottle"."generation"
      END
    WHERE
      "AuthThrottle"."expiresAt" <=
        timezone('UTC', statement_timestamp())
      OR "AuthThrottle"."count" < ${maxAttempts}
    RETURNING
      "count",
      "expiresAt",
      "generation"
  `;

  if (rows.length === 0) {
    return { allowed: false };
  }

  return {
    allowed: true,
    snapshot: rows[0],
  };
}
