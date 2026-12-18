/**
 * DEV database bridge for Playwright (run with tsx, never imported by tests).
 *
 * Playwright loads test files as CommonJS, where the generated Prisma Client
 * (import.meta) cannot load. This process owns the database side instead:
 * it creates synthetic customers with createCustomerHttpTestFixture(),
 * answers fixed read-only inspections about them and removes them.
 *
 * Protocol: JSON Lines over stdin/stdout. Request {"id", "command", ...};
 * response {"id", "ok": true, "result"} or {"id", "ok": false, "error"}.
 * stdout carries only protocol lines; diagnostics go to stderr.
 * The first line is {"ready": true} once the environment checks passed.
 */
import { createInterface } from "node:readline";
import nextEnv from "@next/env";
import {
  assertDatabaseOperation,
  localDatabaseEnvironment,
} from "../../prisma/database-environment-guard";
import {
  createCustomerHttpTestFixture,
} from "../../src/lib/customer-http-test-fixture";

type Customer = Awaited<ReturnType<typeof createCustomerHttpTestFixture>>;

const MAX_CUSTOMERS = 2;

// Nothing but protocol lines may reach stdout.
console.log = console.error;
console.info = console.error;
console.debug = console.error;

function send(line: object) {
  process.stdout.write(`${JSON.stringify(line)}\n`);
}

if (
  process.env.RUN_ACCOUNT_HTTP_DEV_TESTS !== "1" ||
  process.env.RUN_AUTH_THROTTLE_HTTP_DEV_TESTS !== "1" ||
  process.env.NODE_ENV !== "development" ||
  process.env.VERCEL ||
  process.env.VERCEL_ENV
) {
  console.error("CUSTOMER_TEST_BRIDGE_NOT_ALLOWED");
  process.exit(1);
}

nextEnv.loadEnvConfig(process.cwd(), true, {
  info: () => {},
  error: () => {},
});

try {
  // The existing guard, before anything can be written.
  assertDatabaseOperation(process.env, localDatabaseEnvironment(process.env));
} catch (error) {
  console.error(error instanceof Error ? error.message : "UNSAFE_DATABASE");
  process.exit(1);
}

const customers = new Map<string, Customer>();
let created = false;
let cleaned = false;

function owned(userId: unknown) {
  const customer = typeof userId === "string"
    ? customers.get(userId)
    : undefined;

  if (!customer) throw new Error("UNKNOWN_SYNTHETIC_CUSTOMER");

  return customer;
}

async function createCustomers(count: unknown) {
  if (created || cleaned) throw new Error("CUSTOMERS_ALREADY_CREATED");
  if (!Number.isInteger(count) || (count as number) < 1 || (count as number) > MAX_CUSTOMERS) {
    throw new Error("INVALID_CUSTOMER_COUNT");
  }

  created = true;

  // One after another: the bridge never creates customers in parallel.
  for (let i = 0; i < (count as number); i++) {
    const customer = await createCustomerHttpTestFixture();
    customers.set(customer.userId, customer);
  }

  return [...customers.values()].map(({ userId, email, password }) => ({
    userId,
    email,
    password,
  }));
}

async function inspectCustomer(userId: unknown) {
  const { db, userId: id } = owned(userId);

  const [users, accounts, sessions, profiles] = await Promise.all([
    db.user.count({ where: { id } }),
    db.account.count({ where: { userId: id } }),
    db.session.count({ where: { userId: id } }),
    db.customerProfile.findMany({
      where: { userId: id },
      select: {
        userId: true,
        firstName: true,
        lastName: true,
        salutation: true,
        phone: true,
        addresses: {
          select: {
            country: true,
            zip: true,
            city: true,
            street: true,
            addressDetails: true,
            isDefault: true,
          },
        },
      },
    }),
  ]);

  return { users, accounts, sessions, profiles };
}

async function inspectIsolation() {
  const ids = [...customers.keys()];
  const [first] = customers.values();

  if (!first || ids.length < 2) throw new Error("ISOLATION_NEEDS_TWO_CUSTOMERS");

  // Every profile and address of these customers, with its owner.
  const profiles = await first.db.customerProfile.findMany({
    where: { userId: { in: ids } },
    select: {
      userId: true,
      addresses: { select: { profile: { select: { userId: true } } } },
    },
  });

  return ids.map((userId) => {
    const own = profiles.filter((profile) => profile.userId === userId);

    return {
      userId,
      profiles: own.length,
      addresses: own.flatMap((profile) => profile.addresses).length,
      foreignAddresses: own
        .flatMap((profile) => profile.addresses)
        .filter((address) => address.profile.userId !== userId).length,
    };
  });
}

/** Removes every customer of this bridge, then verifies nothing of them remains. */
async function cleanup() {
  const failures: string[] = [];
  const removed: { customer: Customer; profileIds: string[] }[] = [];

  for (const customer of customers.values()) {
    try {
      const profileIds = (await customer.db.customerProfile.findMany({
        where: { userId: customer.userId },
        select: { id: true },
      })).map((profile) => profile.id);

      await customer.cleanup();
      // A repeated call must be harmless.
      await customer.cleanup();

      removed.push({ customer, profileIds });
    } catch (error) {
      failures.push(customer.userId);
      console.error(
        "SYNTHETIC_CUSTOMER_CLEANUP_FAILED",
        customer.userId,
        error instanceof Error ? error.message : "",
      );
    }
  }

  const remaining = [];

  for (const { customer: { db, userId }, profileIds } of removed) {
    remaining.push({
      userId,
      users: await db.user.count({ where: { id: userId } }),
      accounts: await db.account.count({ where: { userId } }),
      sessions: await db.session.count({ where: { userId } }),
      profiles: await db.customerProfile.count({ where: { userId } }),
      addresses: await db.customerAddress.count({
        where: { profileId: { in: profileIds } },
      }),
    });
  }

  if (failures.length) {
    throw new Error(`SYNTHETIC_CUSTOMER_CLEANUP_FAILED ${failures.join(",")}`);
  }

  cleaned = true;

  return { removed: removed.map(({ customer }) => customer.userId), remaining };
}

async function shutdown(code: number) {
  try {
    if (!cleaned && customers.size) await cleanup();
  } catch {
    // Already reported with the synthetic ids on stderr.
    code = 1;
  }

  const [first] = customers.values();
  await first?.db.$disconnect().catch(() => {});

  process.exit(code);
}

const commands: Record<string, (request: Record<string, unknown>) => Promise<unknown>> = {
  createCustomers: (request) => createCustomers(request.count),
  inspectCustomer: (request) => inspectCustomer(request.userId),
  inspectIsolation: () => inspectIsolation(),
  cleanup: () => cleanup(),
};

// Requests run strictly one at a time.
let queue = Promise.resolve();

createInterface({ input: process.stdin }).on("line", (line) => {
  queue = queue.then(async () => {
    let request: Record<string, unknown>;

    try {
      request = JSON.parse(line);
    } catch {
      send({ id: null, ok: false, error: "INVALID_REQUEST" });
      return;
    }

    const { id, command } = request;

    if (command === "shutdown") {
      send({ id, ok: true, result: null });
      await shutdown(0);
      return;
    }

    const run = typeof command === "string" && Object.hasOwn(commands, command)
      ? commands[command]
      : null;

    if (!run) {
      send({ id, ok: false, error: "UNKNOWN_COMMAND" });
      return;
    }

    try {
      send({ id, ok: true, result: await run(request) });
    } catch (error) {
      send({
        id,
        ok: false,
        error: error instanceof Error ? error.message : "COMMAND_FAILED",
      });
    }
  });
}).on("close", () => {
  // The test process ended (normally or not): best-effort cleanup.
  queue = queue.then(() => shutdown(0));
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    queue = queue.then(() => shutdown(1));
  });
}

send({ ready: true });
