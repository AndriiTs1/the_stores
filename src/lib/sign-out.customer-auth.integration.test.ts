/**
 * Stage 3.8c: sign-out and the personal-data guard against the real app (dev server on :3200) and the isolated
 * customer-auth-test PostgreSQL database. Synthetic data only, removed in afterAll.
 *
 *   BETTER_AUTH_URL=http://localhost:3200 ROOT_DOMAIN=localhost:3200 STRIPE_SECRET_KEY= RESEND_API_KEY= \
 *     npm run with-customer-auth-env -- npx next dev -p 3200
 *   npm run with-customer-auth-env -- env RUN_CUSTOMER_AUTH_INTEGRATION_TESTS=1 \
 *     npx vitest run src/lib/sign-out.customer-auth.integration.test.ts
 *
 * Against the HTTPS production preview instead (Stage 3.8d.4; e2e/support/sign-out.ts): add
 *   CUSTOMER_AUTH_BASE_URL=https://localhost:3200 CUSTOMER_AUTH_TLS_CA=<the preview's cert.pem> and --testTimeout=120000
 *   (production builds rate-limit sign-ins; a 429 is waited out).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CUSTOMER_AUTH_BASE as BASE,
  CUSTOMER_AUTH_SESSION_COOKIE as SESSION_COOKIE,
  createCustomerAuthIntegrationFixture,
  customerAuthFetch,
  type CustomerAuthFixture,
} from "./customer-auth-integration-fixture";

const RUN = process.env.RUN_CUSTOMER_AUTH_INTEGRATION_TESTS === "1";
const BINDING = /^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe.runIf(RUN)("Stage 3.8c: sign-out on customer-auth-test", () => {
  let f: CustomerAuthFixture;

  type Request = { cookie?: string; method?: string; origin?: string; body?: unknown; headers?: Record<string, string> };

  /** One request to the app; a 429 from Better Auth's rate limiter (nothing executed) is waited out and repeated. */
  async function http(path: string, { cookie, method = "GET", origin, body, headers = {} }: Request = {}) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const response = await customerAuthFetch(BASE + path, {
        method,
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(origin ? { origin } : {}),
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (response.status !== 429) return response;
      await sleep((Number(response.headers.get("x-retry-after")) || 5) * 1000 + 250);
    }
    throw new Error("RATE_LIMITED");
  }

  async function signIn(user: { email: string; password: string }) {
    const response = await http("/api/auth/sign-in/email", {
      method: "POST",
      origin: BASE,
      body: { email: user.email, password: user.password },
    });
    expect(response.status).toBe(200);
    const cookie = response.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`));
    expect(cookie).toBeTruthy();
    return cookie!.split(";")[0];
  }

  const signOut = (cookie?: string, origin = BASE) =>
    http("/api/auth/sign-out", { method: "POST", origin, cookie, body: {} });

  const tokenOf = (cookie: string) => decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1)).split(".")[0];
  const sessionRow = (cookie: string) => f.db.session.findUnique({ where: { token: tokenOf(cookie) } });
  const sessionsOf = (userId: string) => f.db.session.count({ where: { userId } });

  async function currentUser(cookie: string) {
    const response = await http("/api/auth/get-session?disableCookieCache=true", { cookie });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { user?: { id?: string } } | null;
    return body?.user?.id ?? null;
  }

  const clearsSessionCookie = (response: Response) =>
    response.headers
      .getSetCookie()
      .some((c) => c.startsWith(`${SESSION_COOKIE}=`) && /max-age=0/i.test(c));

  const setsAnyCookie = (response: Response) => response.headers.getSetCookie().length > 0;

  const adminStatus = async (cookie?: string) => (await http(`/s/${f.store.slug}/admin`, { cookie })).status;

  async function checkSession(cookie: string | undefined, binding?: string) {
    const response = await http("/api/account/session", {
      cookie,
      headers: binding === undefined ? {} : { "x-account-view": binding },
    });
    return { response, body: (await response.json()) as Record<string, unknown> };
  }

  /** The opaque view binding the layout rendered for this request's session (from the page's RSC payload). */
  async function bindingOf(cookie: string) {
    const html = await (await http(`/s/${f.store.slug}/de`, { cookie })).text();
    const found = [...html.matchAll(/binding\\*":\\*"([A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43})/g)].map((m) => m[1]);
    expect(new Set(found).size, "one binding per page").toBe(1);
    return { binding: found[0], html };
  }

  beforeAll(async () => {
    for (let i = 0; i < 90; i++) {
      try {
        // A page, not /api/auth/ok: auth endpoints write rate-limit rows before the fixture's baseline.
        if ((await customerAuthFetch(`${BASE}/s/server-probe/de`)).status === 404) break;
      } catch {
        // Server still starting.
      }
      await sleep(1000);
    }
    f = await createCustomerAuthIntegrationFixture();
    // Warm up the store pages once (first compile in next dev).
    await http(`/s/${f.store.slug}/de`);
  }, 240_000);

  afterAll(async () => {
    if (!f) return;
    await f.cleanup();
    expect(await f.remaining()).toEqual({
      users: 0,
      sessions: 0,
      accounts: 0,
      profiles: 0,
      stores: 0,
      orders: 0,
      customers: 0,
      throttles: 0,
      rateLimits: 0,
    });
  }, 120_000);

  describe("sign-out contract (HTTP + PostgreSQL)", () => {
    it("revokes the current session in the database, clears the cookie, old token dead", async () => {
      const current = await signIn(f.a);
      const otherDevice = await signIn(f.a);
      const customerB = await signIn(f.b);
      const staff = await signIn(f.staff);
      expect(await sessionRow(current)).not.toBeNull();

      const response = await signOut(current);
      expect(response.status).toBe(200);
      expect(clearsSessionCookie(response)).toBe(true);

      // 200 alone proves nothing: the row is gone and the old token no longer authenticates.
      expect(await sessionRow(current)).toBeNull();
      expect(await currentUser(current)).toBeNull();
      expect((await checkSession(current)).body.state).toBe("GUEST");

      // Independent sessions stay.
      expect(await sessionRow(otherDevice)).not.toBeNull();
      expect(await currentUser(otherDevice)).toBe(f.a.id);
      expect(await currentUser(customerB)).toBe(f.b.id);
      expect(await currentUser(staff)).toBe(f.staff.id);
      expect(await adminStatus(staff)).toBe(200);
    });

    it("a repeated sign-out with the old cookie answers 200 and changes nothing else", async () => {
      const current = await signIn(f.a);
      const other = await signIn(f.a);
      expect((await signOut(current)).status).toBe(200);
      const before = await sessionsOf(f.a.id);

      const again = await signOut(current);
      expect(again.status).toBe(200);
      expect(await sessionRow(current)).toBeNull();
      expect(await sessionsOf(f.a.id)).toBe(before);
      expect(await currentUser(other)).toBe(f.a.id);
    });

    it("parallel sign-outs of one session all succeed and remove exactly that row", async () => {
      const current = await signIn(f.a);
      const other = await signIn(f.a);
      const before = await sessionsOf(f.a.id);

      const responses = await Promise.all([signOut(current), signOut(current), signOut(current)]);
      expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
      expect(await sessionRow(current)).toBeNull();
      expect(await sessionsOf(f.a.id)).toBe(before - 1);
      expect(await currentUser(other)).toBe(f.a.id);
    });

    it("an expired session: sign-out removes the row and answers 200", async () => {
      const current = await signIn(f.b);
      await f.db.session.update({
        where: { token: tokenOf(current) },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      expect(await currentUser(current)).toBeNull();

      const response = await signOut(current);
      expect(response.status).toBe(200);
      expect(await sessionRow(current)).toBeNull();
    });

    it("an invalid (forged) cookie revokes nothing", async () => {
      const current = await signIn(f.b);
      const forged = `${SESSION_COOKIE}=${encodeURIComponent(`${tokenOf(current)}.forged-signature`)}`;

      const response = await signOut(forged);
      expect(response.status).toBe(200);
      expect(await sessionRow(current)).not.toBeNull();
      expect(await currentUser(current)).toBe(f.b.id);
      expect((await signOut(current)).status).toBe(200);
    });

    it("a foreign Origin is refused with 403: session kept, cookie not cleared", async () => {
      const current = await signIn(f.b);
      const response = await signOut(current, "https://evil.example");
      expect(response.status).toBe(403);
      expect(setsAnyCookie(response)).toBe(false);
      expect(await sessionRow(current)).not.toBeNull();
      expect(await currentUser(current)).toBe(f.b.id);
      expect((await signOut(current)).status).toBe(200);
    });

    it("staff: signing out ends that shared browser session (admin included), other staff sessions stay", async () => {
      const browserSession = await signIn(f.staff);
      const otherDevice = await signIn(f.staff);
      expect(await adminStatus(browserSession)).toBe(200);

      const response = await signOut(browserSession);
      expect(response.status).toBe(200);
      expect(await sessionRow(browserSession)).toBeNull();
      expect(await adminStatus(browserSession)).toBe(307); // to /login
      expect(await adminStatus(otherDevice)).toBe(200);
      expect(await currentUser(otherDevice)).toBe(f.staff.id);
    });
  });

  describe("revocation failures (controlled substitution of the session delegate, real PostgreSQL)", () => {
    /**
     * The app's sign-out hook and Better Auth's real Prisma adapter on the customer-auth-test client; only the
     * session delegate is wrapped to throw on demand. The schema and database rights stay untouched.
     */
    async function faultyAuth() {
      const { betterAuth } = await import("better-auth");
      const { prismaAdapter } = await import("better-auth/adapters/prisma");
      const { signOutRevocation } = await import("./auth-sign-out-hook");
      const faults = { deleteFails: false, verifyFails: false };
      let failNextRead = false;

      const session = new Proxy(f.db.session, {
        get(target, prop) {
          const value = Reflect.get(target, prop, target);
          if (typeof value !== "function") return value;
          return async (...args: unknown[]) => {
            const del = prop === "delete" || prop === "deleteMany";
            if (del && faults.deleteFails) throw new Error("SYNTHETIC_DELETE_FAILURE");
            if (!del && failNextRead && String(prop).startsWith("find")) {
              failNextRead = false;
              throw new Error("SYNTHETIC_READ_FAILURE");
            }
            const result = await (value as (...a: unknown[]) => Promise<unknown>).apply(target, args);
            if (del && faults.verifyFails) failNextRead = true;
            return result;
          };
        },
      });
      const db = new Proxy(f.db, {
        get(target, prop) {
          if (prop === "session") return session;
          const value = Reflect.get(target, prop, target);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });

      const auth = betterAuth({
        baseURL: BASE,
        trustedOrigins: [BASE],
        secret: process.env.BETTER_AUTH_SECRET,
        database: prismaAdapter(db as typeof f.db, { provider: "postgresql" }),
        emailAndPassword: { enabled: true, disableSignUp: true },
        rateLimit: { enabled: false },
        advanced: { disableOriginCheck: false }, // Vitest would skip the Origin check otherwise
        logger: { disabled: true },
        hooks: { before: signOutRevocation },
      });
      const signOutHere = (cookie: string) =>
        auth.handler(
          new Request(`${BASE}/api/auth/sign-out`, {
            method: "POST",
            headers: { origin: BASE, cookie, "content-type": "application/json" },
            body: "{}",
          }),
        );
      return { faults, signOut: signOutHere };
    }

    it("delete fails: 503, cookie kept, session still valid; a retry through the app signs out", async () => {
      const { faults, signOut: signOutFaulty } = await faultyAuth();
      const current = await signIn(f.a);
      faults.deleteFails = true;

      const response = await signOutFaulty(current);
      expect(response.status).toBe(503);
      expect(((await response.json()) as { code?: string }).code).toBe("SIGN_OUT_UNCONFIRMED");
      expect(setsAnyCookie(response)).toBe(false);
      expect(await sessionRow(current)).not.toBeNull();
      expect(await currentUser(current)).toBe(f.a.id);

      const retry = await signOut(current);
      expect(retry.status).toBe(200);
      expect(await sessionRow(current)).toBeNull();
    });

    it("delete succeeds, verification fails: 503 (revoked but unconfirmed), retry answers 200", async () => {
      const { faults, signOut: signOutFaulty } = await faultyAuth();
      const current = await signIn(f.a);
      faults.verifyFails = true;

      const response = await signOutFaulty(current);
      expect(response.status).toBe(503);
      expect(setsAnyCookie(response)).toBe(false);
      expect(await sessionRow(current)).toBeNull(); // 503 means "not confirmed", not "nothing changed"
      expect(await currentUser(current)).toBeNull();

      const retry = await signOut(current);
      expect(retry.status).toBe(200);
      expect(clearsSessionCookie(retry)).toBe(true);
    });
  });

  describe("GET /api/account/session (view binding)", () => {
    it("matches only the session the page was rendered for", async () => {
      const a1 = await signIn(f.a);
      const { binding } = await bindingOf(a1);
      expect(binding).toMatch(BINDING);

      // A's own session.
      const own = await checkSession(a1, binding);
      expect(own.response.status).toBe(200);
      expect(own.body).toEqual({ state: "AUTHORIZED", match: true });

      // Customer B's session with A's page.
      const bCookie = await signIn(f.b);
      expect((await checkSession(bCookie, binding)).body).toEqual({ state: "AUTHORIZED", match: false });

      // A new session of the same customer.
      const a2 = await signIn(f.a);
      expect((await checkSession(a2, binding)).body).toEqual({ state: "AUTHORIZED", match: false });

      // Forged, missing and malformed bindings.
      const flipped = binding.slice(0, -1) + (binding.endsWith("A") ? "B" : "A");
      // (HTTP trims leading and trailing spaces of a header value; an inner one stays.)
      for (const value of [flipped, "", "x", "a.b.c", `${binding}.x`, "x".repeat(4096), binding.replace(".", ". ")]) {
        const result = await checkSession(a1, value);
        expect(result.response.status, value.slice(0, 20)).toBe(200);
        expect(result.body, value.slice(0, 20)).toEqual({ state: "AUTHORIZED", match: false });
      }
      expect((await checkSession(a1)).body).toEqual({ state: "AUTHORIZED", match: false });

      // Signed out (deleted) session.
      expect((await signOut(a1)).status).toBe(200);
      expect((await checkSession(a1, binding)).body).toEqual({ state: "GUEST", match: false });

      // Expired session.
      const { binding: bBinding } = await bindingOf(bCookie);
      await f.db.session.update({
        where: { token: tokenOf(bCookie) },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      expect((await checkSession(bCookie, bBinding)).body).toEqual({ state: "GUEST", match: false });

      // No cookie, an unknown cookie.
      expect((await checkSession(undefined, binding)).body).toEqual({ state: "GUEST", match: false });
      expect((await checkSession(`${SESSION_COOKIE}=garbage`, binding)).body).toEqual({ state: "GUEST", match: false });

      await signOut(a2);
      await signOut(bCookie);
    });

    it("answers carry no token, email, id or secret and are never cached", async () => {
      const cookie = await signIn(f.a);
      const row = await sessionRow(cookie);
      const { binding, html } = await bindingOf(cookie);
      const { response, body } = await checkSession(cookie, binding);
      const text = JSON.stringify(body);

      expect(Object.keys(JSON.parse(text)).sort()).toEqual(["match", "state"]);
      const secret = process.env.BETTER_AUTH_SECRET!;
      expect(secret.length).toBeGreaterThanOrEqual(32);
      for (const value of [tokenOf(cookie), row!.id, f.a.id, f.a.email, secret]) {
        expect(text.includes(value)).toBe(false);
        expect(binding.includes(value)).toBe(false);
      }
      // The page (home, not the account form) holds the binding but no token, session id or secret.
      for (const value of [tokenOf(cookie), row!.id, secret]) expect(html.includes(value)).toBe(false);

      expect(response.headers.get("cache-control")).toBe("private, no-cache, no-store");
      expect(response.headers.get("vary")).toContain("Cookie");
      expect(response.headers.get("set-cookie")).toBeNull();

      // Same request twice, the session ends in between: the second answer is fresh.
      await signOut(cookie);
      expect((await checkSession(cookie, binding)).body).toEqual({ state: "GUEST", match: false });
    });
  });

  describe("access regression", () => {
    it("guest, customer and staff boundaries are unchanged", async () => {
      // Guest: sign-in screen, no admin, no session.
      const guestAccount = await (await http(`/s/${f.store.slug}/de/account`)).text();
      expect(guestAccount).toContain('id="login-email"');
      expect(await adminStatus()).toBe(307);
      expect((await checkSession(undefined)).body).toEqual({ state: "GUEST", match: false });

      // Customer: Account Center, no admin.
      const customer = await signIn(f.b);
      const page = await (await http(`/s/${f.store.slug}/de/account`, { cookie: customer })).text();
      expect(page).not.toContain('id="login-email"');
      expect(page).toContain("Persönliche Daten");
      expect(page).toContain(">Abmelden</span></button>");
      // Refused, but as 500: the admin layout calls forbidden() without experimental.authInterrupts. Same on main
      // (pre-existing, outside Stage 3.8); reported, not changed here.
      const admin = await http(`/s/${f.store.slug}/admin`, { cookie: customer });
      expect(admin.status).not.toBe(200);
      expect(await admin.text()).not.toContain(">Dashboard<");

      // Staff: admin.
      const staff = await signIn(f.staff);
      expect(await adminStatus(staff)).toBe(200);

      await signOut(customer);
      await signOut(staff);
    });
  });

  describe("browser regression (Chromium, one viewport; the full matrix is Stage 3.8d)", () => {
    it("sign in, save the profile, sign out from the Account Center: cart kept; guest checkout works", async () => {
      const { chromium } = await import("playwright-core");
      const browser = await chromium.launch();
      try {
        // Over HTTPS: the preview's local certificate, accepted in this isolated context only.
        const context = await browser.newContext({
          baseURL: BASE,
          viewport: { width: 1440, height: 900 },
          ignoreHTTPSErrors: BASE.startsWith("https:"),
        });
        const page = await context.newPage();
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const account = `/s/${f.store.slug}/de/account`;
        const field = (name: string) => page.locator(`form [name="${name}"]:visible`);

        // SIGN IN through the real form (after hydration).
        await page.goto(account, { waitUntil: "networkidle" });
        await page.locator("#login-email").fill(f.a.email);
        await page.locator("#login-password").fill(f.a.password);
        // Better Auth allows 3 sign-ins per 10 s: after the HTTP tests a 429 is waited out and the form sent again.
        let status = 0;
        for (let attempt = 0; attempt < 4 && status !== 200; attempt++) {
          const signedIn = page.waitForResponse((r) => r.url().endsWith("/api/auth/sign-in/email"));
          await page.getByRole("button", { name: "Anmelden", exact: true }).click();
          const response = await signedIn;
          status = response.status();
          if (status === 429) await sleep((Number(await response.headerValue("x-retry-after")) || 10) * 1000 + 500);
        }
        expect(status).toBe(200);
        await field("firstName").waitFor();

        // ACCOUNT CENTER: save the profile.
        await page.getByRole("button", { name: "Herr", exact: true }).click();
        const profile = { firstName: "Synthetic", lastName: f.tag, street: "Teststrasse 1", zip: "8001", city: "Zürich" };
        for (const [name, value] of Object.entries(profile)) await field(name).fill(value);
        await page.getByRole("button", { name: "Änderungen speichern" }).click();
        await page.getByRole("status").filter({ hasText: "Änderungen gespeichert." }).waitFor();
        await page.reload();
        for (const [name, value] of Object.entries(profile)) {
          await page.waitForFunction(
            ([n, v]) => [...document.querySelectorAll<HTMLInputElement>(`form [name="${n}"]`)].some((i) => i.value === v),
            [name, value],
          );
        }
        expect(await f.db.customerProfile.count({ where: { userId: f.a.id } })).toBe(1);

        // Cart as a signed-in customer.
        await page.goto(`/s/${f.store.slug}/en/p/${f.product.slug}`);
        await page.getByRole("main").getByRole("button", { name: "Add to cart", exact: true }).click();
        await page.waitForURL(`**/s/${f.store.slug}/en/cart`);
        const cartCookie = `cart_${f.store.id}`;
        expect((await context.cookies()).some((c) => c.name === cartCookie)).toBe(true);

        // SIGN OUT through the sidebar button.
        const before = (await context.cookies()).find((c) => c.name === SESSION_COOKIE)!;
        await page.goto(account);
        await page.getByRole("button", { name: "Abmelden", exact: true }).click();
        await page.locator("#login-email").waitFor();
        expect(await f.db.session.findUnique({ where: { token: decodeURIComponent(before.value).split(".")[0] } })).toBeNull();
        const after = await context.cookies();
        expect(after.some((c) => c.name === SESSION_COOKIE)).toBe(false);
        expect(after.some((c) => c.name === cartCookie)).toBe(true);

        // The cart survived.
        await page.goto(`/s/${f.store.slug}/en/cart`);
        expect(await page.getByRole("main").getByRole("textbox", { name: "Quantity", exact: true }).inputValue()).toBe("1");

        // The production preview (https) takes no orders without a Stripe key (lib/payments.ts, "closed"): back to
        // the cart, nothing ordered. The dev server runs a guest checkout in test mode instead.
        if (BASE.startsWith("https:")) {
          await page.goto(`/s/${f.store.slug}/en/checkout/initialize`);
          await page.waitForURL(`**/s/${f.store.slug}/en/cart`);
          expect(await f.db.order.count({ where: { storeId: f.store.id } })).toBe(0);
          expect(errors).toEqual([]);
          await context.close();
          return;
        }

        // Guest checkout (test payment mode: no Stripe key, no money, no email).
        await page.goto(`/s/${f.store.slug}/en/checkout/initialize`);
        await page.waitForURL(`**/s/${f.store.slug}/en/checkout`);
        const mr = page.getByRole("main").getByRole("button", { name: "Mr.", exact: true });
        if (await mr.count()) await mr.click();
        const guest = {
          firstName: "Guest",
          lastName: f.tag,
          name: `Guest ${f.tag}`,
          email: `guest-${f.tag}@example.invalid`,
          street: "Teststrasse 2",
          zip: "8001",
          city: "Zürich",
        };
        for (const [name, value] of Object.entries(guest)) {
          const input = page.locator(`main input[name="${name}"]:visible`);
          if (await input.count()) await input.fill(value);
        }
        await page.locator("main form button[type=submit]").click();
        await page.waitForURL(/\/order\//, { timeout: 60_000 });

        const orders = await f.db.order.findMany({ where: { storeId: f.store.id }, select: { status: true, email: true } });
        expect(orders).toHaveLength(1);
        expect(orders[0].email).toBe(guest.email);
        expect(orders[0].status).toBe("PAID");
        expect(errors).toEqual([]);
        await context.close();
      } catch (error) {
        // Diagnosis only, outside the repository (synthetic data; no cookies or passwords on screen).
        const pages = browser.contexts().flatMap((c) => c.pages());
        if (process.env.CUSTOMER_AUTH_FAILURE_SCREENSHOT && pages[0]) {
          await pages[0].screenshot({ path: process.env.CUSTOMER_AUTH_FAILURE_SCREENSHOT, fullPage: true });
        }
        throw error;
      } finally {
        await browser.close();
      }
    }, 240_000);
  });
});
