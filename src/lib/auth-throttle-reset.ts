import "server-only";

import { db } from "@/lib/db";
import { createAuthThrottleKey } from "./auth-throttle-key";

import type { AuthThrottleSnapshot } from "./auth-throttle";

export async function resetAuthAccountThrottle(
  email: string,
  snapshot: AuthThrottleSnapshot,
): Promise<boolean> {
  const key = createAuthThrottleKey(email);

  const result = await db.authThrottle.deleteMany({
    where: {
      key,
      count: snapshot.count,
      expiresAt: snapshot.expiresAt,
      generation: snapshot.generation,
    },
  });

  return result.count === 1;
}
