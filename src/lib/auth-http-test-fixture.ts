import { loadEnvConfig } from "@next/env";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import {
  assertDatabaseOperation,
  localDatabaseEnvironment,
} from "../../prisma/database-environment-guard";

export async function createAuthHttpTestFixture() {
  if (
    process.env.RUN_AUTH_THROTTLE_HTTP_DEV_TESTS !== "1" ||
    process.env.NODE_ENV !== "development"
  ) {
    throw new Error("AUTH_HTTP_FIXTURE_NOT_ALLOWED");
  }

  loadEnvConfig(process.cwd(), true);

  assertDatabaseOperation(process.env, localDatabaseEnvironment(process.env));

  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    throw new Error("HOSTED_AUTH_FIXTURE_NOT_ALLOWED");
  }

  const base = "http://localhost:3000";

  if (
    ![base, `${base}/`].includes(
      process.env.BETTER_AUTH_URL ?? "",
    )
  ) {
    throw new Error("INVALID_AUTH_HTTP_TEST_URL");
  }

  const userId = randomUUID();
  const accountId = randomUUID();
  const email = `throttle-http-${userId}@example.invalid`;
  const password = randomUUID() + randomUUID();

  const { createAuthThrottleKey } =
    await import("./auth-throttle-key");

  const key = createAuthThrottleKey(email);
  const passwordHash = await hashPassword(password);

  const { db } = await import("./db");

  await db.$transaction(async (tx) => {
    const existing = await tx.authThrottle.findUnique({
      where: { key },
    });

    if (existing) {
      throw new Error("SYNTHETIC_THROTTLE_ALREADY_EXISTS");
    }

    await tx.user.create({
      data: {
        id: userId,
        name: "Synthetic HTTP Test",
        email,
        emailVerified: true,
      },
    });

    await tx.account.create({
      data: {
        id: accountId,
        accountId: userId,
        providerId: "credential",
        userId,
        password: passwordHash,
      },
    });
  });

  async function cleanup() {
    assertDatabaseOperation(process.env, localDatabaseEnvironment(process.env));

    await db.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { email: true },
      });

      if (!user || user.email !== email) {
        throw new Error("SYNTHETIC_USER_IDENTITY_MISMATCH");
      }

      await tx.user.delete({
        where: { id: userId, email },
      });

      await tx.authThrottle.deleteMany({
        where: { key },
      });
    });
  }

  return {
    base,
    db,
    userId,
    accountId,
    email,
    password,
    key,
    cleanup,
  };
}
