import {
  createAuthHttpTestFixture,
} from "./auth-http-test-fixture";
import type { StoreRole } from "./store-role-policy";
import {
  assertDatabaseOperation,
  localDatabaseEnvironment,
} from "../../prisma/database-environment-guard";

export async function createAdminHttpTestFixture(
  role: StoreRole,
) {
  if (
    process.env.RUN_ADMIN_HTTP_DEV_TESTS !== "1" ||
    process.env.RUN_AUTH_THROTTLE_HTTP_DEV_TESTS !== "1" ||
    process.env.NODE_ENV !== "development" ||
    process.env.VERCEL ||
    process.env.VERCEL_ENV
  ) {
    throw new Error("ADMIN_HTTP_FIXTURE_NOT_ALLOWED");
  }

  if (!["OWNER", "MANAGER", "STAFF"].includes(role)) {
    throw new Error("INVALID_SYNTHETIC_STORE_ROLE");
  }

  const fixture = await createAuthHttpTestFixture();

  try {
    assertDatabaseOperation(process.env, localDatabaseEnvironment(process.env));

    const store = await fixture.db.store.findUniqueOrThrow({
      where: { slug: "demo" },
      select: { id: true, slug: true },
    });

    await fixture.db.storeMembership.create({
      data: {
        userId: fixture.userId,
        storeId: store.id,
        role,
      },
    });

    return {
      ...fixture,
      storeId: store.id,
      storeSlug: store.slug,
      role,
    };
  } catch (error) {
    await fixture.cleanup();
    throw error;
  }
}
