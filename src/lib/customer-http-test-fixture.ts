import {
  createAuthHttpTestFixture,
} from "./auth-http-test-fixture";
import {
  assertDatabaseOperation,
  localDatabaseEnvironment,
} from "../../prisma/database-environment-guard";

const SYNTHETIC_USER_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * A synthetic Account Center customer for local DEV acceptance:
 * a verified credential user without any staff or seller role.
 */
export async function createCustomerHttpTestFixture() {
  if (
    process.env.RUN_ACCOUNT_HTTP_DEV_TESTS !== "1" ||
    process.env.RUN_AUTH_THROTTLE_HTTP_DEV_TESTS !== "1" ||
    process.env.NODE_ENV !== "development" ||
    process.env.VERCEL ||
    process.env.VERCEL_ENV
  ) {
    throw new Error("CUSTOMER_HTTP_FIXTURE_NOT_ALLOWED");
  }

  const fixture = await createAuthHttpTestFixture();

  try {
    assertDatabaseOperation(process.env, localDatabaseEnvironment(process.env));

    const { userId, email } = fixture;

    if (
      !SYNTHETIC_USER_ID.test(userId) ||
      !email.endsWith("@example.invalid") ||
      !email.includes(userId)
    ) {
      throw new Error("SYNTHETIC_CUSTOMER_IDENTITY_INVALID");
    }

    const user = await fixture.db.user.findUnique({
      where: { id: userId },
      select: {
        email: true,
        emailVerified: true,
        _count: {
          select: {
            platformMemberships: true,
            storeMemberships: true,
            sellerMemberships: true,
          },
        },
      },
    });

    if (!user || user.email !== email || user.emailVerified !== true) {
      throw new Error("SYNTHETIC_CUSTOMER_IDENTITY_INVALID");
    }

    if (
      user._count.platformMemberships !== 0 ||
      user._count.storeMemberships !== 0 ||
      user._count.sellerMemberships !== 0
    ) {
      throw new Error("SYNTHETIC_CUSTOMER_HAS_ROLES");
    }
  } catch (error) {
    await fixture.cleanup();
    throw error;
  }

  // The shared cleanup removes only this user (verified id and email);
  // repeated calls reuse the same result instead of failing.
  let cleaning: Promise<void> | null = null;

  function cleanup() {
    cleaning ??= fixture.cleanup().catch((error: unknown) => {
      cleaning = null;
      throw error;
    });

    return cleaning;
  }

  return {
    ...fixture,
    cleanup,
  };
}
