import { beforeEach, describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { signOutRevocation, SIGN_OUT_UNCONFIRMED } from "./auth-sign-out-hook";

const ORIGIN = "http://localhost:3000";
const PASSWORD = "synthetic correct horse battery staple";

type Faults = {
  deleteSession: boolean;
  /** findOne calls on "session" to let through before failing (-1: never fail). */
  findSessionFailsAfter: number;
  deleteSessionAfterHook: boolean;
};

function setup({ hook = true } = {}) {
  const tables: Record<string, Record<string, unknown>[]> = { user: [], session: [], account: [], verification: [] };
  const faults: Faults = { deleteSession: false, findSessionFailsAfter: -1, deleteSessionAfterHook: false };
  let sessionFinds = 0;
  let sessionDeletes = 0;
  const base = memoryAdapter(tables);
  const database = ((options: Parameters<typeof base>[0]) => {
    const adapter = base(options);
    return {
      ...adapter,
      findOne: async (args: Parameters<typeof adapter.findOne>[0]) => {
        if (args.model === "session" && faults.findSessionFailsAfter >= 0 && sessionFinds++ >= faults.findSessionFailsAfter) {
          throw new Error("synthetic read outage");
        }
        return adapter.findOne(args);
      },
      delete: async (args: Parameters<typeof adapter.delete>[0]) => {
        if (args.model === "session") {
          sessionDeletes += 1;
          if (faults.deleteSession) throw new Error("synthetic delete outage");
          if (faults.deleteSessionAfterHook && sessionDeletes > 1) throw new Error("synthetic repeat delete error");
        }
        return adapter.delete(args);
      },
    };
  }) as unknown as typeof base;

  const auth = betterAuth({
    secret: "synthetic-test-secret-not-for-production-123456789",
    baseURL: ORIGIN,
    database,
    rateLimit: { enabled: false },
    // Better Auth skips the Origin check when NODE_ENV is test; the app runs with it, so the test does too.
    advanced: { disableOriginCheck: false },
    logger: { disabled: true },
    emailAndPassword: { enabled: true },
    ...(hook ? { hooks: { before: signOutRevocation } } : {}),
  });

  const sessionCookie = (response: Response) => {
    const cookie = response.headers.getSetCookie().find((c) => c.startsWith("better-auth.session_token="));
    if (!cookie) throw new Error("no session cookie");
    return cookie.split(";")[0];
  };

  async function signUp(email: string) {
    return sessionCookie(await auth.api.signUpEmail({ body: { email, password: PASSWORD, name: "Synthetic" }, asResponse: true }));
  }
  async function signIn(email: string) {
    return sessionCookie(await auth.api.signInEmail({ body: { email, password: PASSWORD }, asResponse: true }));
  }
  const signOut = (cookie?: string, origin = ORIGIN) =>
    auth.handler(new Request(`${ORIGIN}/api/auth/sign-out`, {
      method: "POST",
      headers: { origin, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: "{}",
    }));
  const valid = async (cookie: string) => Boolean(await auth.api.getSession({ headers: new Headers({ cookie }) }));
  const clearsCookie = (response: Response) =>
    response.headers.getSetCookie().some((c) => c.startsWith("better-auth.session_token=") && /Max-Age=0/i.test(c));

  return {
    tables, faults, signUp, signIn, signOut, valid, clearsCookie,
    resetCounters: () => { sessionFinds = 0; sessionDeletes = 0; },
  };
}

describe("sign-out session revocation (Better Auth before hook)", () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it("deletes the current session, clears the cookie and answers 200", async () => {
    const cookie = await t.signUp("a@example.invalid");
    const response = await t.signOut(cookie);
    expect(response.status).toBe(200);
    expect(t.clearsCookie(response)).toBe(true);
    expect(t.tables.session).toHaveLength(0);
    expect(await t.valid(cookie)).toBe(false);
  });

  it("keeps the cart: only Better Auth's own cookies are cleared", async () => {
    const cookie = await t.signUp("a@example.invalid");
    const response = await t.signOut(`${cookie}; cart_store-1=%5B%5D`);
    expect(response.status).toBe(200);
    const cleared = response.headers.getSetCookie().map((c) => c.split("=")[0]);
    expect(cleared.length).toBeGreaterThan(0);
    for (const name of cleared) expect(name, name).toMatch(/^better-auth\./);
  });

  it("answers 200 without a session cookie", async () => {
    const response = await t.signOut();
    expect(response.status).toBe(200);
  });

  it("ignores a forged cookie and revokes nothing", async () => {
    const cookie = await t.signUp("a@example.invalid");
    const [name, value] = cookie.split("=");
    const forged = `${name}=${value.slice(0, -4)}AAAA`;
    const response = await t.signOut(forged);
    expect(response.status).toBe(200);
    expect(t.tables.session).toHaveLength(1);
    expect(await t.valid(cookie)).toBe(true);
  });

  it("answers 503 and keeps the cookie when the delete fails, then succeeds on retry", async () => {
    const cookie = await t.signUp("a@example.invalid");
    t.faults.deleteSession = true;
    const failed = await t.signOut(cookie);
    expect(failed.status).toBe(503);
    expect((await failed.json()).code).toBe(SIGN_OUT_UNCONFIRMED);
    expect(t.clearsCookie(failed)).toBe(false);
    expect(await t.valid(cookie)).toBe(true);

    t.faults.deleteSession = false;
    const retry = await t.signOut(cookie);
    expect(retry.status).toBe(200);
    expect(t.clearsCookie(retry)).toBe(true);
    expect(await t.valid(cookie)).toBe(false);
  });

  it("answers 503 when the deletion cannot be confirmed, although it happened; the retry confirms it", async () => {
    const cookie = await t.signUp("a@example.invalid");
    t.resetCounters();
    t.faults.findSessionFailsAfter = 1; // the first lookup works, the confirming lookup fails
    const unconfirmed = await t.signOut(cookie);
    expect(unconfirmed.status).toBe(503);
    expect(t.clearsCookie(unconfirmed)).toBe(false);
    expect(t.tables.session).toHaveLength(0);

    t.faults.findSessionFailsAfter = -1;
    const retry = await t.signOut(cookie);
    expect(retry.status).toBe(200);
    expect(t.clearsCookie(retry)).toBe(true);
  });

  it("answers 503 when the session cannot be read at all", async () => {
    const cookie = await t.signUp("a@example.invalid");
    t.resetCounters();
    t.faults.findSessionFailsAfter = 0;
    const response = await t.signOut(cookie);
    expect(response.status).toBe(503);
    expect(t.clearsCookie(response)).toBe(false);
  });

  it("stays 200 when the endpoint's own repeated delete fails after the hook revoked the session", async () => {
    const cookie = await t.signUp("a@example.invalid");
    t.resetCounters();
    t.faults.deleteSessionAfterHook = true;
    const response = await t.signOut(cookie);
    expect(response.status).toBe(200);
    expect(t.clearsCookie(response)).toBe(true);
    expect(t.tables.session).toHaveLength(0);
  });

  it("is idempotent when the response was lost: the old cookie signs out again with 200", async () => {
    const cookie = await t.signUp("a@example.invalid");
    expect((await t.signOut(cookie)).status).toBe(200);
    const again = await t.signOut(cookie);
    expect(again.status).toBe(200);
    expect(t.clearsCookie(again)).toBe(true);
  });

  it("handles parallel sign-outs of the same session", async () => {
    const cookie = await t.signUp("a@example.invalid");
    const responses = await Promise.all([t.signOut(cookie), t.signOut(cookie), t.signOut(cookie)]);
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(t.tables.session).toHaveLength(0);
  });

  it("keeps the Origin check: a foreign origin is refused before any revocation", async () => {
    const cookie = await t.signUp("a@example.invalid");
    const response = await t.signOut(cookie, "https://evil.example");
    expect(response.status).toBe(403);
    expect(t.tables.session).toHaveLength(1);
    expect(await t.valid(cookie)).toBe(true);
  });

  it("revokes only the current session: other sessions of the user and of staff stay valid", async () => {
    const customer = await t.signUp("customer@example.invalid");
    const otherDevice = await t.signIn("customer@example.invalid");
    const staff = await t.signUp("staff@example.invalid");
    expect(t.tables.session).toHaveLength(3);

    expect((await t.signOut(customer)).status).toBe(200);
    expect(await t.valid(customer)).toBe(false);
    expect(await t.valid(otherDevice)).toBe(true);
    expect(await t.valid(staff)).toBe(true);
    expect(t.tables.session).toHaveLength(2);
  });
});

describe("Better Auth 1.7.27 sign-out without the hook (control)", () => {
  it("answers 200 and clears the cookie although the delete failed, leaving the session valid", async () => {
    const t = setup({ hook: false });
    const cookie = await t.signUp("a@example.invalid");
    t.faults.deleteSession = true;
    const response = await t.signOut(cookie);
    expect(response.status).toBe(200);
    expect(t.clearsCookie(response)).toBe(true);
    expect(await t.valid(cookie)).toBe(true);
  });
});
