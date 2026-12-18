import { readFileSync } from "node:fs";
import { request as httpsRequest } from "node:https";
import { isAbsolute } from "node:path";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";
import { getDict } from "../../src/lib/i18n";
import { getSignOutMessages } from "../../src/lib/i18n-sign-out";
import { startBridge, type Bridge } from "./account-session";

/**
 * Shared by the SIGN OUT browser tests (Stage 3.8d.4): sign-out-visual.e2e.ts and sign-out.e2e.ts run against
 * the local HTTPS production preview of the AUTH branch on the isolated customer-auth-test database. Synthetic
 * data only, through customer-auth-bridge.mts (exact removal at the end); nothing runs without the opt-in below.
 *
 * Running them (from the repository root; <cert.pem> / <key.pem>: a short-lived localhost certificate and its key
 * kept outside the repository, as scripts/customer-auth-preview-server.mts requires):
 *
 *   1. Build and serve the preview on 127.0.0.1:3200:
 *        npm run with-customer-auth-env -- env NODE_ENV=production THE_STORES_LOCAL_PRODUCTION_PREVIEW=1 \
 *          BETTER_AUTH_URL=https://localhost:3200 ROOT_DOMAIN=localhost:3200 STRIPE_SECRET_KEY= RESEND_API_KEY= \
 *          npx next build
 *        npm run with-customer-auth-env -- env NODE_ENV=production THE_STORES_LOCAL_PRODUCTION_PREVIEW=1 \
 *          BETTER_AUTH_URL=https://localhost:3200 ROOT_DOMAIN=localhost:3200 STRIPE_SECRET_KEY= RESEND_API_KEY= \
 *          THE_STORES_PREVIEW_TLS_KEY=<key.pem> THE_STORES_PREVIEW_TLS_CERT=<cert.pem> \
 *          NODE_EXTRA_CA_CERTS=<cert.pem> npx tsx scripts/customer-auth-preview-server.mts
 *   2. Check it with that certificate as the only trusted one (no -k):
 *        curl --cacert <cert.pem> -s -o /dev/null -w "%{http_code}" https://localhost:3200/s/server-probe/de   → 404
 *   3. The browser tests, one worker (Better Auth allows 3 sign-ins per 10 s):
 *        npm run with-customer-auth-env -- env RUN_CUSTOMER_AUTH_INTEGRATION_TESTS=1 \
 *          E2E_BASE_URL=https://localhost:3200 E2E_TLS_CA=<cert.pem> npx playwright test \
 *          e2e/sign-out-visual.e2e.ts e2e/sign-out.e2e.ts \
 *          --project=sign-out-chromium --project=sign-out-firefox --project=sign-out-webkit --workers=1
 *   4. The HTTP / database integration tests on the same preview:
 *        npm run with-customer-auth-env -- env RUN_CUSTOMER_AUTH_INTEGRATION_TESTS=1 \
 *          CUSTOMER_AUTH_BASE_URL=https://localhost:3200 CUSTOMER_AUTH_TLS_CA=<cert.pem> \
 *          npx vitest run src/lib/sign-out.customer-auth.integration.test.ts --testTimeout=120000
 *        (production builds rate-limit sign-ins: waiting out a 429 takes longer than Vitest's 5 s default)
 *
 * Without the opt-in these files are skipped (npm run test:e2e) and Vitest never loads *.e2e.ts (npm test).
 */
export const SIGN_OUT_BASE = "https://localhost:3200";
export const LOCALES = ["de", "fr", "it", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const SESSION_COOKIE = "__Secure-better-auth.session_token";
export const SESSION_CHECK = "**/api/account/session";
export const SIGN_OUT_REQUEST = "**/api/auth/sign-out";

/** Opt-in: the customer-auth wrapper, RUN_CUSTOMER_AUTH_INTEGRATION_TESTS=1, the preview's URL and certificate. */
export function skipUnlessSignOutRun() {
  test.skip(
    process.env.RUN_CUSTOMER_AUTH_INTEGRATION_TESTS !== "1" ||
      process.env.E2E_BASE_URL !== SIGN_OUT_BASE ||
      !process.env.E2E_TLS_CA,
    "SIGN OUT browser tests: opt-in only (e2e/support/sign-out.ts)",
  );
}

/**
 * The preview presents the certificate given in E2E_TLS_CA (absolute path, outside the repository), checked with
 * that certificate as the only trusted one; the browsers' isolated contexts then accept that local certificate.
 */
export async function expectPreviewCertificate() {
  const caPath = process.env.E2E_TLS_CA!;
  expect(isAbsolute(caPath), "E2E_TLS_CA absolute").toBe(true);
  const ca = readFileSync(caPath);
  const status = await new Promise<number>((resolve, reject) => {
    const request = httpsRequest(`${SIGN_OUT_BASE}/s/server-probe/de`, { ca }, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    });
    request.on("error", reject);
    request.end();
  });
  expect(status, "preview reachable with its own certificate trusted").toBe(404);
}

export type Person = { id: string; email: string; password: string };
export type Profile = { firstName: string; lastName: string; city: string; street: string };
export type Fixture = {
  tag: string;
  store: { id: string; slug: string };
  product: { slug: string };
  /** The Outlet store and the further products (only with the wishlist catalog). */
  outlet: { slug: string; name: string };
  catalog: { storeSlug: string; id: string; slug: string }[];
  a: Person;
  b: Person;
  staff: Person;
  profiles: { A: Profile; B: Profile };
};

/** The bridge with this run's synthetic customers A and B, a staff member and a store. */
export async function startSignOutFixture({ wishlistCatalog = false } = {}) {
  const bridge: Bridge = await startBridge("e2e/support/customer-auth-bridge.mts");
  const f = await bridge.request<Fixture>("create", { wishlistCatalog });
  let stopped = false;

  async function stop() {
    if (stopped) return;
    stopped = true;
    const { remaining } = await bridge.request<{ remaining: Record<string, number> }>("cleanup");
    await bridge.stop(true);
    expect(remaining, "nothing of the run remains").toEqual({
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
  }

  return { f, bridge, stop };
}

export const t = (locale: Locale) => getSignOutMessages(locale);
export const dict = (locale: Locale) => getDict(locale);

/** The account panel's own texts (components/account-panel-entry.tsx). */
export const PANEL_ACCOUNT_LINK: Record<Locale, string> = {
  de: "Mein Konto",
  fr: "Mon compte",
  it: "Il mio account",
  en: "My account",
};

export const paths = (f: Fixture) => ({
  home: (l: Locale = "de") => `/s/${f.store.slug}/${l}`,
  account: (l: Locale = "de") => `/s/${f.store.slug}/${l}/account`,
  product: (l: Locale = "en") => `/s/${f.store.slug}/${l}/p/${f.product.slug}`,
  cart: (l: Locale = "en") => `/s/${f.store.slug}/${l}/cart`,
});

/**
 * Records, per document, whether A's or B's data is visible (text, or a visible and not inert input's value) at
 * every animation frame where it changes; lines are streamed out (survive reloads) through __report.
 */
export function visibilityRecorder(f: Fixture) {
  const of = (p: Profile, person: Person) => [person.email, p.firstName, p.lastName, p.city];
  return `(() => {
    const A = ${JSON.stringify(of(f.profiles.A, f.a))}, B = ${JSON.stringify(of(f.profiles.B, f.b))};
    const t0 = performance.now();
    const visible = (list) => {
      const text = document.body ? document.body.innerText : "";
      const inputs = Array.from(document.querySelectorAll("input")).filter((i) =>
        i.checkVisibility && i.checkVisibility({ visibilityProperty: true }) && !i.closest("[inert]"));
      return list.some((v) => text.includes(v) || inputs.some((i) => i.value.includes(v)));
    };
    window.__vis = () => ({ A: visible(A), B: visible(B) });
    let last = "";
    const frame = () => {
      const now = "A=" + visible(A) + " B=" + visible(B);
      if (now !== last) {
        last = now;
        if (window.__report) window.__report(Math.round(performance.now() - t0) + "ms " + location.pathname + " " + now);
      }
      if (performance.now() - t0 < 120000) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  })()`;
}

/** An isolated context on the preview (its local certificate accepted here only), with the recorder. */
export async function recordingContext(
  browser: Browser,
  f: Fixture,
  options: BrowserContextOptions = {},
  initScripts: string[] = [],
) {
  const context = await browser.newContext({
    baseURL: SIGN_OUT_BASE,
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 900 },
    ...options,
  });
  const frames: string[] = [];
  await context.exposeBinding("__report", (_source, line: string) => void frames.push(line));
  await context.addInitScript(visibilityRecorder(f));
  for (const script of initScripts) await context.addInitScript(script);
  return { context, frames };
}

export const visibleData = (page: Page) =>
  page.evaluate(() => (window as unknown as { __vis?: () => { A: boolean; B: boolean } }).__vis?.() ?? { A: false, B: false });

export const NO_BROADCAST_CHANNEL = "delete window.BroadcastChannel;";
export const NO_LOCAL_STORAGE =
  "Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });";

// Better Auth allows 3 sign-ins per 10 s per client: the tests pace themselves and wait out a 429.
let lastSignIn = 0;
async function paced(page: Page) {
  const wait = lastSignIn + 3_500 - Date.now();
  if (wait > 0) await page.waitForTimeout(wait);
  lastSignIn = Date.now();
}

/** Signs in through Better Auth's endpoint from the page (setup only; the form is covered by signInWithForm). */
export async function signIn(page: Page, person: Person) {
  for (let attempt = 0; attempt < 8; attempt++) {
    await paced(page);
    const status = await page.evaluate(
      async (body) =>
        (await fetch("/api/auth/sign-in/email", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        })).status,
      { email: person.email, password: person.password },
    );
    if (status === 200) return;
    expect(status, "sign-in").toBe(429);
    await page.waitForTimeout(11_000);
  }
  throw new Error("SIGN_IN_RATE_LIMITED");
}

/** Signs in through the real form of the Account page (DE) and waits until the form is confirmed and shown. */
export async function signInWithForm(page: Page, person: Person, account: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    await paced(page);
    await page.goto(account);
    await page.locator("#login-email").fill(person.email);
    await page.locator("#login-password").fill(person.password);
    const response = page.waitForResponse((r) => r.url().endsWith("/api/auth/sign-in/email"));
    await page.getByRole("button", { name: "Anmelden", exact: true }).click();
    const status = (await response).status();
    if (status === 429) {
      await page.waitForTimeout(11_000);
      continue;
    }
    expect(status, "sign-in").toBe(200);
    await page.locator('[data-form-ready="true"]').waitFor({ timeout: 20_000 });
    return;
  }
  throw new Error("SIGN_IN_RATE_LIMITED");
}

/** The signed-in user's email as Better Auth sees it now (fresh, no cookie cache). */
export const currentEmail = (page: Page) =>
  page.evaluate(async () => {
    const response = await fetch("/api/auth/get-session?disableCookieCache=true", { cache: "no-store" });
    const body = (await response.json()) as { user?: { email?: string } } | null;
    return body?.user?.email ?? null;
  });

export async function sessionToken(context: BrowserContext) {
  const cookie = (await context.cookies()).find((c) => c.name === SESSION_COOKIE);
  return cookie ? decodeURIComponent(cookie.value).split(".")[0] : null;
}

/** Every document request of the page's main frame (reloads and navigations), from now on. */
export function documentLoads(page: Page) {
  const loads: string[] = [];
  page.on("request", (r) => {
    if (r.resourceType() === "document" && r.frame() === page.mainFrame()) loads.push(r.url());
  });
  return loads;
}

/** Every session check of the page, with start and end times: concurrency and spacing. */
export function sessionChecks(page: Page) {
  const checks: { start: number; end: number | null }[] = [];
  const open = new Map<object, { start: number; end: number | null }>();
  page.on("request", (r) => {
    if (!r.url().includes("/api/account/session")) return;
    const entry = { start: Date.now(), end: null as number | null };
    open.set(r, entry);
    checks.push(entry);
  });
  const done = (r: object) => {
    const entry = open.get(r);
    if (entry) entry.end = Date.now();
    open.delete(r);
  };
  page.on("requestfinished", done);
  page.on("requestfailed", done);
  return {
    checks,
    /** The most checks in flight at once. */
    peak() {
      const events = checks.flatMap((c) => [
        [c.start, 1],
        [c.end ?? Number.MAX_SAFE_INTEGER, -1],
      ]) as [number, number][];
      events.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      let now = 0;
      let peak = 0;
      for (const [, delta] of events) peak = Math.max(peak, (now += delta));
      return peak;
    },
  };
}

/** No horizontal scrolling of the document. */
export async function expectNoHorizontalScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll, "no horizontal scroll").toBeLessThanOrEqual(client);
}

/**
 * Presses Tab until `target` has the focus (at most `max` times): reachable by keyboard. WebKit on macOS moves
 * through buttons and links with Option+Tab (Safari's default; plain Tab reaches form fields only).
 */
export async function tabTo(
  page: Page,
  target: ReturnType<Page["locator"]>,
  browserName: string,
  { max = 80, fromTop = true } = {},
) {
  const key = browserName === "webkit" ? "Alt+Tab" : "Tab";
  if (fromTop) {
    // Start at the top of the page in every browser: a blurred element would leave the start point after it
    // (Firefox). A temporary, unfocusable-by-Tab marker at the start of the body takes the focus, then goes.
    await page.evaluate(() => {
      const marker = document.createElement("span");
      marker.tabIndex = -1;
      marker.dataset.tabStart = "";
      document.body.prepend(marker);
      marker.focus();
      window.scrollTo(0, 0);
    });
    await page.keyboard.press(key);
    await page.evaluate(() => document.querySelector("[data-tab-start]")?.remove());
  }
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return i + (fromTop ? 1 : 0);
    await page.keyboard.press(key);
  }
  throw new Error("NOT_REACHABLE_BY_KEYBOARD");
}

/** What has the focus: its role or tag and its name (for the record). */
export const focusedElement = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body) return "body";
    return `${el.getAttribute("role") ?? el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}"`;
  });

/** Holds every request matching `url` until released (fulfilled or continued by the test). */
export async function holdRequests(page: Page, url: string) {
  const held: { continue: () => Promise<void>; fulfill: (o: object) => Promise<void>; abort: () => Promise<void> }[] = [];
  await page.route(url, (route) => void held.push(route as never));
  return {
    held,
    /**
     * Waits until a request is actually held (the UI may show its pending state before the route sees it), answers
     * the held requests (unrouting first would let them through to the server), then stops holding.
     */
    async release(how: "continue" | { status: number; body: string } | "abort") {
      await expect.poll(() => held.length, { message: `a request to ${url} held` }).toBeGreaterThan(0);
      for (const route of held.splice(0)) {
        if (how === "continue") await route.continue().catch(() => {});
        else if (how === "abort") await route.abort().catch(() => {});
        else await route.fulfill({ status: how.status, contentType: "application/json", body: how.body }).catch(() => {});
      }
      await page.unroute(url);
    },
  };
}

/** Counts the requests to `path` from now on (e.g. sign-outs sent). */
export function requestCount(page: Page, path: string) {
  const counter = { count: 0 };
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === path) counter.count++;
  });
  return counter;
}

/**
 * A pending sign-out button (Stage 3.8d.4a): aria-disabled, not disabled, busy, and it looks exactly like the same
 * button with the native `disabled` it had before: opacity, cursor and colour are compared with a disabled clone of
 * it without the pending classes, once its fade has finished.
 */
export async function expectPendingButton(button: ReturnType<Page["locator"]>) {
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await expect(button).toHaveAttribute("aria-busy", "true");
  await expect(button).not.toHaveAttribute("disabled");
  await button.page().mouse.move(0, 0); // no hover on either of the two compared
  const compare = () =>
    button.evaluate((el) => {
      const clone = el.cloneNode(true) as HTMLButtonElement;
      for (const name of ["cursor-not-allowed", "opacity-40!", "cursor-wait", "text-muted"]) clone.classList.remove(name);
      clone.removeAttribute("aria-disabled");
      clone.disabled = true;
      clone.style.position = "absolute";
      clone.style.visibility = "hidden";
      clone.style.transition = "none";
      el.parentElement!.appendChild(clone);
      const pick = (node: Element) => {
        const s = getComputedStyle(node);
        return { opacity: s.opacity, cursor: s.cursor, color: s.color, background: s.backgroundColor };
      };
      const result = { pending: pick(el), disabledBefore: pick(clone) };
      clone.remove();
      return result;
    });
  await expect.poll(async () => {
    const { pending, disabledBefore } = await compare();
    return JSON.stringify(pending) === JSON.stringify(disabledBefore);
  }, { message: "the pending look equals the former disabled look", timeout: 3_000 }).toBe(true);
}

export const isFocused = (locator: ReturnType<Page["locator"]>) =>
  locator.evaluate((el) => el === document.activeElement);
