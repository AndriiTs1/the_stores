/**
 * customer-auth-test database bridge for the SIGN OUT browser tests (Stage 3.8d.4; run with tsx, never imported
 * by tests). Same JSON Lines protocol as customer-test-bridge.mts (startBridge in account-session.ts), but on the
 * isolated customer-auth-test database through createCustomerAuthIntegrationFixture(): synthetic customers A and
 * B, a staff member and a store tagged with this run, fixed inspections of them, exact removal at the end.
 *
 * Only under the customer-auth wrapper with RUN_CUSTOMER_AUTH_INTEGRATION_TESTS=1 (the fixture refuses anything
 * else). stdout carries only protocol lines; diagnostics go to stderr.
 */
import { createInterface } from "node:readline";
import {
  createCustomerAuthIntegrationFixture,
  type CustomerAuthFixture,
} from "../../src/lib/customer-auth-integration-fixture";

// Nothing but protocol lines may reach stdout.
console.log = console.error;
console.info = console.error;
console.debug = console.error;

function send(line: object) {
  process.stdout.write(`${JSON.stringify(line)}\n`);
}

if (process.env.RUN_CUSTOMER_AUTH_INTEGRATION_TESTS !== "1" || process.env.VERCEL || process.env.VERCEL_ENV) {
  console.error("CUSTOMER_AUTH_BRIDGE_NOT_ALLOWED");
  process.exit(1);
}

type Who = "a" | "b" | "staff";

let fixture: CustomerAuthFixture | null = null;
let cleaned = false;

function current() {
  if (!fixture || cleaned) throw new Error("FIXTURE_NOT_CREATED");
  return fixture;
}

function user(who: unknown) {
  const f = current();
  if (who !== "a" && who !== "b" && who !== "staff") throw new Error("UNKNOWN_SYNTHETIC_USER");
  return f[who as Who];
}

/** Synthetic profile data, unique to the run: easy to spot on screen, never real. */
const profileOf = (who: "A" | "B", run: string) => ({
  firstName: `Synth${who}${run}`,
  lastName: `Probe${who}${run}`,
  city: `City${who}${run}`,
  street: `Street${who} ${run}`,
});

async function create(wishlistCatalog: unknown) {
  if (fixture || cleaned) throw new Error("FIXTURE_ALREADY_CREATED");
  fixture = await createCustomerAuthIntegrationFixture({ wishlistCatalog: wishlistCatalog === true });
  const f = fixture;
  const profiles = { A: profileOf("A", f.run), B: profileOf("B", f.run) };

  for (const [who, owner] of [["A", f.a], ["B", f.b]] as const) {
    const p = profiles[who];
    const profile = await f.db.customerProfile.create({
      data: { userId: owner.id, firstName: p.firstName, lastName: p.lastName },
    });
    await f.db.customerAddress.create({
      data: { profileId: profile.id, country: "CH", zip: "8001", city: p.city, street: p.street, isDefault: true },
    });
  }

  const person = ({ id, email, password }: { id: string; email: string; password: string }) => ({
    id,
    email,
    password,
  });

  return {
    base: f.base,
    tag: f.tag,
    store: { id: f.store.id, slug: f.store.slug },
    product: { slug: f.product.slug },
    outlet: { slug: f.outlet.slug, name: f.outlet.name },
    catalog: f.catalog,
    a: person(f.a),
    b: person(f.b),
    staff: person(f.staff),
    profiles,
  };
}

/** Session rows of one synthetic user. */
const sessions = async (who: unknown) => current().db.session.count({ where: { userId: user(who).id } });

/** Whether the session of this cookie token still exists (the token only, never printed). */
async function sessionExists(token: unknown) {
  if (typeof token !== "string" || !token) throw new Error("TOKEN_REQUIRED");
  const f = current();
  const row = await f.db.session.findUnique({ where: { token }, select: { userId: true } });
  const own: string[] = [f.a.id, f.b.id, f.staff.id];
  if (row && !own.includes(row.userId)) throw new Error("FOREIGN_SESSION");
  return row !== null;
}

/** Ends a user's sessions on the server: deleted (revoked) or expired in place. */
async function endSessions(who: unknown, how: unknown) {
  const { id } = user(who);
  const { db } = current();
  if (how === "revoke") return (await db.session.deleteMany({ where: { userId: id } })).count;
  if (how === "expire") {
    return (await db.session.updateMany({
      where: { userId: id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    })).count;
  }
  throw new Error("UNKNOWN_END");
}

/** Removes every session of the synthetic users (between scenarios). */
async function resetSessions() {
  const f = current();
  return (await f.db.session.deleteMany({ where: { userId: { in: [f.a.id, f.b.id, f.staff.id] } } })).count;
}

/** The saved default-address cities of A and B (a refused stale save leaves them unchanged). */
async function profiles() {
  const f = current();
  const rows = await f.db.customerProfile.findMany({
    where: { userId: { in: [f.a.id, f.b.id] } },
    select: { userId: true, firstName: true, addresses: { select: { city: true } } },
  });
  const of = (id: string) => rows.filter((r) => r.userId === id).map((r) => ({
    firstName: r.firstName,
    cities: r.addresses.map((a) => a.city),
  }));
  return { a: of(f.a.id), b: of(f.b.id) };
}

async function cleanup() {
  if (!fixture) return { remaining: null };
  await fixture.cleanup();
  await fixture.cleanup(); // a repeated call must be harmless
  const remaining = await fixture.remaining();
  cleaned = true;
  return { remaining };
}

async function shutdown(code: number) {
  try {
    if (fixture && !cleaned) await cleanup();
  } catch (error) {
    console.error("SYNTHETIC_CLEANUP_FAILED", error instanceof Error ? error.message : "");
    code = 1;
  }
  await fixture?.db.$disconnect().catch(() => {});
  process.exit(code);
}

const commands: Record<string, (request: Record<string, unknown>) => Promise<unknown>> = {
  create: (request) => create(request.wishlistCatalog),
  sessions: (request) => sessions(request.who),
  sessionExists: (request) => sessionExists(request.token),
  endSessions: (request) => endSessions(request.who, request.how),
  resetSessions: () => resetSessions(),
  profiles: () => profiles(),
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

    const run = typeof command === "string" && Object.hasOwn(commands, command) ? commands[command] : null;

    if (!run) {
      send({ id, ok: false, error: "UNKNOWN_COMMAND" });
      return;
    }

    try {
      send({ id, ok: true, result: await run(request) });
    } catch (error) {
      send({ id, ok: false, error: error instanceof Error ? error.message : "COMMAND_FAILED" });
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
