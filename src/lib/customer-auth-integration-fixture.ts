import { parse } from "dotenv";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { hashPassword } from "better-auth/crypto";
import {
  assertDatabaseOperation,
  CUSTOMER_AUTH_TEST,
  localDatabaseEnvironment,
} from "../../prisma/database-environment-guard";

/** The customer-auth dev server (own port; port 3000 serves the OUTLET DEV database). */
export const CUSTOMER_AUTH_BASE = "http://localhost:3200";

/**
 * Synthetic data for the Stage 3.8c sign-out integration tests, only in the customer-auth-test database:
 *   npm run with-customer-auth-env -- env RUN_CUSTOMER_AUTH_INTEGRATION_TESTS=1 npx vitest run <file>
 *
 * Everything carries this run's tag: users <role>-<run>@example.invalid, store auth-it-<run>. cleanup() removes
 * exactly these records (and what the tests did with them: sessions, orders of the synthetic store, throttle and
 * rate-limit rows created during the run), checking identities first. Never copies real data, never seeds.
 */
export async function createCustomerAuthIntegrationFixture() {
  const allowed = () => {
    if (
      process.env.RUN_CUSTOMER_AUTH_INTEGRATION_TESTS !== "1" ||
      localDatabaseEnvironment(process.env) !== CUSTOMER_AUTH_TEST ||
      process.env.VERCEL ||
      process.env.VERCEL_ENV
    ) {
      throw new Error("CUSTOMER_AUTH_FIXTURE_NOT_ALLOWED");
    }
    assertDatabaseOperation(process.env, CUSTOMER_AUTH_TEST);
  };

  allowed();
  // Only the auth secret (throttle keys, in-process auth), from .env.local: under Vitest (NODE_ENV=test) @next/env
  // skips that file. Nothing else is read; DATABASE_URL stays the wrapper's.
  process.env.BETTER_AUTH_SECRET ??= parse(readFileSync(".env.local")).BETTER_AUTH_SECRET;
  allowed();

  const run = randomUUID().slice(0, 8);
  const { db } = await import("./db");
  const rateLimitBefore = new Set((await db.rateLimit.findMany({ select: { id: true } })).map((r) => r.id));
  const removal = await runRemoval(run, rateLimitBefore);
  const { tag, users: identities } = removal;

  const person = (role: (typeof ROLES)[number], name: string) => ({
    id: randomUUID(),
    role,
    name,
    email: identities[role],
    password: randomUUID() + randomUUID(),
  });
  const a = person("customer-a", "Synthetic Customer A");
  const b = person("customer-b", "Synthetic Customer B");
  const staff = person("staff", "Synthetic Staff");
  const users = [a, b, staff];

  const ids = {
    store: randomUUID(),
    seller: randomUUID(),
    location: randomUUID(),
    product: randomUUID(),
    variant: randomUUID(),
  };
  const store = { id: ids.store, slug: removal.storeSlug, name: removal.storeName };
  const product = { id: ids.product, slug: `item-${run}` };

  const cleanup = once(removal.remove);

  try {
    await db.$transaction(async (tx) => {
      for (const user of users) {
        await tx.user.create({ data: { id: user.id, name: user.name, email: user.email, emailVerified: true } });
        await tx.account.create({
          data: {
            id: randomUUID(),
            accountId: user.id,
            providerId: "credential",
            userId: user.id,
            password: await hashPassword(user.password),
          },
        });
      }
      await tx.store.create({ data: { id: store.id, slug: store.slug, name: store.name } });
      await tx.seller.create({
        data: { id: ids.seller, storeId: store.id, type: "HOUSE", status: "ACTIVE", name: store.name, slug: "house" },
      });
      await tx.location.create({ data: { id: ids.location, storeId: store.id, name: `Warehouse ${tag}` } });
      await tx.product.create({
        data: {
          id: product.id,
          storeId: store.id,
          sellerId: ids.seller,
          slug: product.slug,
          status: "ACTIVE",
          title: { de: `Testartikel ${tag}`, fr: `Article ${tag}`, it: `Articolo ${tag}`, en: `Test item ${tag}` },
          images: [],
          optionNames: [],
        },
      });
      await tx.productVariant.create({
        data: { id: ids.variant, productId: product.id, sku: tag, price: 5000, options: {} },
      });
      await tx.inventoryLevel.create({ data: { variantId: ids.variant, locationId: ids.location, quantity: 5 } });
      await tx.storeMembership.create({ data: { userId: staff.id, storeId: store.id, role: "STAFF" } });
    }, TRANSACTION);
  } catch (error) {
    await cleanup();
    throw error;
  }

  return { base: CUSTOMER_AUTH_BASE, db, run, tag, store, product, a, b, staff, cleanup, remaining: removal.remaining };
}

const ROLES = ["customer-a", "customer-b", "staff"] as const;

/** The test database may be waking up (Neon autosuspend): wait for a connection instead of failing the cleanup. */
const TRANSACTION = { maxWait: 30_000, timeout: 60_000 };

/**
 * Removal of one run's records, identified exactly: users by their run e-mails (and ids found under them), the
 * store by slug and name. Used by the fixture's cleanup and to recover a run whose cleanup did not finish.
 * `rateLimitBefore`: the rate-limit rows that existed before the run (all others were written by it).
 */
export async function runRemoval(run: string, rateLimitBefore: ReadonlySet<string>) {
  if (!/^[0-9a-f]{8}$/.test(run)) throw new Error("SYNTHETIC_RUN_INVALID");
  if (
    process.env.RUN_CUSTOMER_AUTH_INTEGRATION_TESTS !== "1" ||
    localDatabaseEnvironment(process.env) !== CUSTOMER_AUTH_TEST
  ) {
    throw new Error("CUSTOMER_AUTH_FIXTURE_NOT_ALLOWED");
  }
  assertDatabaseOperation(process.env, CUSTOMER_AUTH_TEST);
  const tag = `s38c-${run}`;
  const users = Object.fromEntries(ROLES.map((role) => [role, `${role}-${tag}@example.invalid`])) as Record<
    (typeof ROLES)[number],
    string
  >;
  const emails = Object.values(users);
  const storeSlug = `auth-it-${run}`;
  const storeName = `Synthetic Store ${tag}`;
  const { db } = await import("./db");
  const { createAuthThrottleKey } = await import("./auth-throttle-key");
  // Computed before anything is created: a missing secret stops the run here, not in its cleanup.
  const throttleKeys = emails.map((email) => createAuthThrottleKey(email));
  const before = [...rateLimitBefore];

  async function remove() {
    assertDatabaseOperation(process.env, CUSTOMER_AUTH_TEST);
    await db.$transaction(async (tx) => {
      const store = await tx.store.findUnique({ where: { slug: storeSlug }, select: { id: true, name: true } });
      if (store) {
        if (store.name !== storeName) throw new Error("SYNTHETIC_STORE_IDENTITY_MISMATCH");
        await tx.orderItem.deleteMany({ where: { order: { storeId: store.id } } });
        await tx.order.deleteMany({ where: { storeId: store.id } });
        await tx.customer.deleteMany({ where: { storeId: store.id } });
        await tx.inventoryLevel.deleteMany({ where: { location: { storeId: store.id } } });
        await tx.product.deleteMany({ where: { storeId: store.id } }); // variants cascade
        await tx.location.deleteMany({ where: { storeId: store.id } });
        await tx.seller.deleteMany({ where: { storeId: store.id } });
        await tx.storeMembership.deleteMany({ where: { storeId: store.id } });
        await tx.store.delete({ where: { id: store.id } });
      }
      // Sessions, accounts and profiles cascade with the user.
      await tx.user.deleteMany({ where: { email: { in: emails } } });
      await tx.authThrottle.deleteMany({ where: { key: { in: throttleKeys } } });
      await tx.rateLimit.deleteMany({ where: { id: { notIn: before } } });
    }, TRANSACTION);
  }

  /** What is left of this run (all zero after removal). */
  async function remaining() {
    const userIds = (await db.user.findMany({ where: { email: { in: emails } }, select: { id: true } })).map((u) => u.id);
    const store = await db.store.findUnique({ where: { slug: storeSlug }, select: { id: true } });
    const storeId = store?.id ?? "";
    const [usersLeft, sessions, accounts, profiles, stores, orders, customers, throttles, rateLimits] =
      await Promise.all([
        db.user.count({ where: { email: { contains: tag } } }),
        db.session.count({ where: { userId: { in: userIds } } }),
        db.account.count({ where: { userId: { in: userIds } } }),
        db.customerProfile.count({ where: { userId: { in: userIds } } }),
        db.store.count({ where: { slug: storeSlug } }),
        db.order.count({ where: { OR: [{ storeId }, { email: { contains: tag } }] } }),
        db.customer.count({ where: { OR: [{ storeId }, { email: { contains: tag } }] } }),
        db.authThrottle.count({ where: { key: { in: throttleKeys } } }),
        db.rateLimit.count({ where: { id: { notIn: before } } }),
      ]);
    return { users: usersLeft, sessions, accounts, profiles, stores, orders, customers, throttles, rateLimits };
  }

  return { tag, users, storeSlug, storeName, remove, remaining };
}

/** Repeated calls share one cleanup; a failed one may be retried. */
function once(task: () => Promise<void>) {
  let running: Promise<void> | null = null;
  return () =>
    (running ??= task().catch((error: unknown) => {
      running = null;
      throw error;
    }));
}

export type CustomerAuthFixture = Awaited<ReturnType<typeof createCustomerAuthIntegrationFixture>>;
