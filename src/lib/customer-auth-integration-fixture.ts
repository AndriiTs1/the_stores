import { parse } from "dotenv";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { request as httpsRequest } from "node:https";
import { isAbsolute } from "node:path";
import { hashPassword } from "better-auth/crypto";
import {
  assertDatabaseOperation,
  CUSTOMER_AUTH_TEST,
  localDatabaseEnvironment,
} from "../../prisma/database-environment-guard";

/**
 * The customer-auth server on its own port (port 3000 serves the OUTLET DEV database): the dev server
 * (http, default) or the local HTTPS production preview (CUSTOMER_AUTH_BASE_URL=https://localhost:3200,
 * scripts/customer-auth-preview-server.mts). Nothing else is accepted.
 */
const CUSTOMER_AUTH_ORIGINS = ["http://localhost:3200", "https://localhost:3200"];
export const CUSTOMER_AUTH_BASE = (() => {
  const base = process.env.CUSTOMER_AUTH_BASE_URL ?? CUSTOMER_AUTH_ORIGINS[0];
  if (!CUSTOMER_AUTH_ORIGINS.includes(base)) throw new Error("CUSTOMER_AUTH_BASE_URL_NOT_ALLOWED");
  return base;
})();

/** Better Auth's session cookie on that server (secure cookies over HTTPS). */
export const CUSTOMER_AUTH_SESSION_COOKIE = CUSTOMER_AUTH_BASE.startsWith("https:")
  ? "__Secure-better-auth.session_token"
  : "better-auth.session_token";

/**
 * fetch() for the customer-auth server. Over HTTPS the preview's own certificate is trusted for these requests
 * only (CUSTOMER_AUTH_TLS_CA: absolute path of that certificate, outside the repository); certificate checks stay
 * on and nothing process-wide changes. Redirects are never followed.
 */
export async function customerAuthFetch(url: string, init: RequestInit = {}): Promise<Response> {
  if (!url.startsWith("https:")) return fetch(url, { ...init, redirect: "manual" });
  const caPath = process.env.CUSTOMER_AUTH_TLS_CA;
  if (!caPath || !isAbsolute(caPath)) throw new Error("CUSTOMER_AUTH_TLS_CA_REQUIRED");
  const ca = readFileSync(caPath);
  const body = typeof init.body === "string" ? init.body : undefined;
  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      url,
      { method: init.method ?? "GET", headers: Object.fromEntries(new Headers(init.headers).entries()), ca },
      (incoming) => {
        const chunks: Buffer[] = [];
        incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
        incoming.on("end", () => {
          const headers = new Headers();
          for (let i = 0; i < incoming.rawHeaders.length; i += 2) {
            headers.append(incoming.rawHeaders[i], incoming.rawHeaders[i + 1]);
          }
          const status = incoming.statusCode ?? 500;
          const empty = status === 204 || status === 304;
          resolve(new Response(empty ? null : Buffer.concat(chunks), { status, headers }));
        });
        incoming.on("error", reject);
      },
    );
    request.on("error", reject);
    request.end(body);
  });
}

/**
 * Synthetic data for the Stage 3.8c sign-out integration tests, only in the customer-auth-test database:
 *   npm run with-customer-auth-env -- env RUN_CUSTOMER_AUTH_INTEGRATION_TESTS=1 npx vitest run <file>
 *
 * Everything carries this run's tag: users <role>-<run>@example.invalid, store auth-it-<run>. cleanup() removes
 * exactly these records (and what the tests did with them: sessions, orders of the synthetic store, throttle and
 * rate-limit rows created during the run), checking identities first. Never copies real data, never seeds.
 */
export async function createCustomerAuthIntegrationFixture({
  /** Also a second product in the store and an Outlet store with two products (the shared wishlist tests). */
  wishlistCatalog = false,
}: { wishlistCatalog?: boolean } = {}) {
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
  // A run never starts on top of another run's records: those need recovery (runRemoval) first.
  const leftovers = await retrying(() =>
    Promise.all([
      db.user.count({ where: { email: { contains: "-s38c-" } } }),
      db.store.count({ where: { slug: { startsWith: "auth-it-" } } }),
      db.customer.count({ where: { email: { contains: "-s38c-" } } }),
      db.order.count({ where: { email: { contains: "-s38c-" } } }),
    ]),
  );
  if (leftovers.some((n) => n > 0)) throw new Error("SYNTHETIC_LEFTOVERS_PRESENT");
  const rateLimitBefore = new Set(
    (await retrying(() => db.rateLimit.findMany({ select: { id: true } }))).map((r) => r.id),
  );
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
  const outlet = {
    id: randomUUID(),
    seller: randomUUID(),
    location: randomUUID(),
    slug: removal.outletSlug,
    name: removal.outletName,
  };
  /** The wishlist catalog's further products (wishlistCatalog only), with their store. */
  const catalog: { storeSlug: string; id: string; slug: string }[] = [];

  const cleanup = once(removal.remove);

  try {
    await retrying(() => db.$transaction(async (tx) => {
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
      if (wishlistCatalog) {
        const addProduct = async (storeId: string, sellerId: string, locationId: string, slug: string, name: string) => {
          const productId = randomUUID();
          const variantId = randomUUID();
          await tx.product.create({
            data: {
              id: productId,
              storeId,
              sellerId,
              slug,
              status: "ACTIVE",
              title: { de: `${name} ${tag}`, fr: `${name} ${tag}`, it: `${name} ${tag}`, en: `${name} ${tag}` },
              images: [],
              optionNames: [],
            },
          });
          await tx.productVariant.create({
            data: { id: variantId, productId, sku: `${tag}-${slug}`, price: 4000, options: {} },
          });
          await tx.inventoryLevel.create({ data: { variantId, locationId, quantity: 5 } });
          catalog.push({ storeSlug: storeId === store.id ? store.slug : outlet.slug, id: productId, slug });
        };
        await addProduct(store.id, ids.seller, ids.location, `second-${run}`, "Second item");
        await tx.store.create({ data: { id: outlet.id, slug: outlet.slug, name: outlet.name } });
        await tx.seller.create({
          data: { id: outlet.seller, storeId: outlet.id, type: "HOUSE", status: "ACTIVE", name: outlet.name, slug: "house" },
        });
        await tx.location.create({ data: { id: outlet.location, storeId: outlet.id, name: `Outlet warehouse ${tag}` } });
        await addProduct(outlet.id, outlet.seller, outlet.location, `outlet-one-${run}`, "Outlet one");
        await addProduct(outlet.id, outlet.seller, outlet.location, `outlet-two-${run}`, "Outlet two");
      }
    }, TRANSACTION));
  } catch (error) {
    await cleanup();
    throw error;
  }

  return {
    base: CUSTOMER_AUTH_BASE,
    db,
    run,
    tag,
    store,
    product,
    outlet: { id: outlet.id, slug: outlet.slug, name: outlet.name },
    catalog,
    a,
    b,
    staff,
    cleanup,
    remaining: removal.remaining,
  };
}

const ROLES = ["customer-a", "customer-b", "staff"] as const;

/** The test database may be waking up (Neon autosuspend): wait for a connection instead of failing the cleanup. */
const TRANSACTION = { maxWait: 30_000, timeout: 60_000 };

/** Connection-level failures only (database waking up, dropped connection); data errors are never retried. */
const TRANSIENT = new Set(["P1001", "P1002", "P1008", "P1017", "P2024", "P2028"]);
const isTransient = (error: unknown) =>
  TRANSIENT.has((error as { code?: string })?.code ?? "") ||
  /ECONNRESET|ETIMEDOUT|ECONNREFUSED|Connection terminated|socket hang up/i.test(String((error as Error)?.message));

/** At most 4 attempts, 2 s, 4 s, 6 s apart; every attempt is a whole transaction (all or nothing). */
async function retrying<T>(task: () => Promise<T>, attempts = 4): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= attempts || !isTransient(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
}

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
  // The Outlet store of the wishlist catalog (created only on request; always removed if present).
  const outletSlug = `${storeSlug}-outlet`;
  const outletName = `Synthetic Outlet ${tag}`;
  const identities = [
    { slug: storeSlug, name: storeName },
    { slug: outletSlug, name: outletName },
  ];
  const { db } = await import("./db");
  const { createAuthThrottleKey } = await import("./auth-throttle-key");
  // Computed before anything is created: a missing secret stops the run here, not in its cleanup.
  const throttleKeys = emails.map((email) => createAuthThrottleKey(email));
  const before = [...rateLimitBefore];

  /** Idempotent; retried on transient connection errors; fails unless nothing of the run is left afterwards. */
  async function remove() {
    assertDatabaseOperation(process.env, CUSTOMER_AUTH_TEST);
    await retrying(() => removeOnce());
    const left = await retrying(() => remaining());
    if (Object.values(left).some((n) => n !== 0)) throw new Error("SYNTHETIC_CLEANUP_INCOMPLETE");
  }

  async function removeOnce() {
    await db.$transaction(async (tx) => {
      for (const identity of identities) {
        const store = await tx.store.findUnique({ where: { slug: identity.slug }, select: { id: true, name: true } });
        if (store) {
          if (store.name !== identity.name) throw new Error("SYNTHETIC_STORE_IDENTITY_MISMATCH");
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
    const slugs = identities.map((identity) => identity.slug);
    const storeIds = (await db.store.findMany({ where: { slug: { in: slugs } }, select: { id: true } })).map((s) => s.id);
    const [usersLeft, sessions, accounts, profiles, stores, orders, customers, throttles, rateLimits] =
      await Promise.all([
        db.user.count({ where: { email: { contains: tag } } }),
        db.session.count({ where: { userId: { in: userIds } } }),
        db.account.count({ where: { userId: { in: userIds } } }),
        db.customerProfile.count({ where: { userId: { in: userIds } } }),
        db.store.count({ where: { slug: { in: slugs } } }),
        db.order.count({ where: { OR: [{ storeId: { in: storeIds } }, { email: { contains: tag } }] } }),
        db.customer.count({ where: { OR: [{ storeId: { in: storeIds } }, { email: { contains: tag } }] } }),
        db.authThrottle.count({ where: { key: { in: throttleKeys } } }),
        db.rateLimit.count({ where: { id: { notIn: before } } }),
      ]);
    return { users: usersLeft, sessions, accounts, profiles, stores, orders, customers, throttles, rateLimits };
  }

  return { tag, users, storeSlug, storeName, outletSlug, outletName, remove, remaining };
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
