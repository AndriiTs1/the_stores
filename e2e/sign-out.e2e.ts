import { expect, test, type Page } from "@playwright/test";
import {
  currentEmail,
  dict,
  documentLoads,
  expectPendingButton,
  expectPreviewCertificate,
  focusedElement,
  holdRequests,
  isFocused,
  NO_BROADCAST_CHANNEL,
  NO_LOCAL_STORAGE,
  paths,
  recordingContext,
  requestCount,
  SESSION_CHECK,
  SESSION_COOKIE,
  SIGN_OUT_BASE,
  SIGN_OUT_REQUEST,
  sessionChecks,
  sessionToken,
  signIn,
  signInWithForm,
  skipUnlessSignOutRun,
  startSignOutFixture,
  t,
  tabTo,
  visibleData,
  type Fixture,
} from "./support/sign-out";

/**
 * Stage 3.8d.4, SIGN OUT functional regression in the project's browser (sign-out-chromium / -firefox / -webkit)
 * against the HTTPS production preview and customer-auth-test: the sign-out itself (server session, cookie, old
 * token), repeated and double sign-outs, errors and retry with the keyboard focus kept (Stage 3.8d.4a), the phone
 * panel, independent sessions, the cart, other tabs, Back/Forward,
 * A → sign-out → B, a stale profile save, no BroadcastChannel / localStorage (bounded by the 45 s confirmation),
 * the 30 s checks, no parallel checks, no reload loops and the retry backoff.
 *
 * Failures of the sign-out endpoint and of the session check are substituted at the network layer; the server is
 * not changed. Opt-in only: how to run them in e2e/support/sign-out.ts.
 */
skipUnlessSignOutRun();
test.describe.configure({ mode: "serial", timeout: 120_000 });

const MAX_AGE_MS = 45_000; // CONFIRMATION_MAX_AGE_MS
const INTERVAL_MS = 30_000; // CHECK_INTERVAL_MS, ± 10 %
const BACKOFF_MS = 5_000; // RETRY_BACKOFF_MS

let fixture: Awaited<ReturnType<typeof startSignOutFixture>>;
let f: Fixture;
let p: ReturnType<typeof paths>;

test.beforeAll(async () => {
  await expectPreviewCertificate();
  fixture = await startSignOutFixture();
  f = fixture.f;
  p = paths(f);
});

test.afterAll(async () => {
  await fixture?.stop();
});

test.beforeEach(async () => {
  await fixture.bridge.request("resetSessions");
});

const sessions = (who: "a" | "b" | "staff") => fixture.bridge.request<number>("sessions", { who });
const sessionExists = (token: string | null) => fixture.bridge.request<boolean>("sessionExists", { token });
const sidebarSignOut = (page: Page) => page.locator("aside").getByRole("button", { name: t("de").signOut, exact: true });
const formReady = (page: Page) => page.locator('[data-form-ready="true"]').waitFor({ timeout: 20_000 });
const aFrames = (frames: string[], from = 0) => frames.slice(from).filter((line) => line.includes("A=true"));

/** Better Auth's view of a cookie that is no longer in the browser: from a separate, cookie-less request. */
async function userOfCookie(page: Page, token: string) {
  const response = await page.request.fetch(`${SIGN_OUT_BASE}/api/auth/get-session?disableCookieCache=true`, {
    headers: { cookie: `${SESSION_COOKIE}=${token}` },
    ignoreHTTPSErrors: true,
  });
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { user?: { id?: string } } | null;
  return body?.user?.id ?? null;
}

test("sign-out: server session and cookie removed, old token dead, repeated sign-out harmless, cart kept", async ({ browser }) => {
  const { context, frames } = await recordingContext(browser, f);
  const page = await context.newPage();
  await page.goto(p.home());
  await signIn(page, f.a);
  await page.goto(p.product());
  await page.getByRole("main").getByRole("button", { name: "Add to cart", exact: true }).click();
  await page.waitForURL(`**${p.cart()}`);
  const fullCookie = (await context.cookies()).find((c) => c.name === SESSION_COOKIE)!.value;
  const token = await sessionToken(context);
  expect(await sessionExists(token)).toBe(true);

  await page.goto(p.account());
  await formReady(page);
  const posts: string[] = [];
  page.on("request", (r) => r.url().endsWith("/api/auth/sign-out") && posts.push(r.method()));
  await sidebarSignOut(page).click();
  await page.locator("#login-email").waitFor();
  const signedOut = frames.length;

  expect(posts).toEqual(["POST"]);
  expect(await sessionExists(token), "server session deleted").toBe(false);
  expect(await sessionToken(context), "cookie removed").toBeNull();
  expect(await currentEmail(page)).toBeNull();
  expect(await userOfCookie(page, fullCookie), "old token no longer valid").toBeNull();

  // Repeated sign-out with the old cookie: 200, nothing else changes.
  const before = await Promise.all([sessions("a"), sessions("b"), sessions("staff")]);
  const again = await page.request.post(`${SIGN_OUT_BASE}/api/auth/sign-out`, {
    headers: { cookie: `${SESSION_COOKIE}=${fullCookie}`, origin: SIGN_OUT_BASE },
    data: {},
    ignoreHTTPSErrors: true,
  });
  expect(again.status()).toBe(200);
  expect(await Promise.all([sessions("a"), sessions("b"), sessions("staff")])).toEqual(before);

  // The cart survived.
  expect((await context.cookies()).some((c) => c.name === `cart_${f.store.id}`)).toBe(true);
  await page.goto(p.cart());
  await expect(page.getByRole("main").getByRole("textbox", { name: "Quantity", exact: true })).toHaveValue("1");
  expect(aFrames(frames, signedOut)).toEqual([]);
  await context.close();
});

test("Enter, Space, double click, click: one request each; network, 500, 503 keep the session and the focus; keyboard retry signs out", async ({ browser, browserName }) => {
  const { context, frames } = await recordingContext(browser, f);
  const page = await context.newPage();
  await page.goto(p.home());
  await signIn(page, f.a);
  await page.goto(p.account());
  await formReady(page);
  const m = t("de");
  const button = sidebarSignOut(page);
  const pending = page.locator("aside").getByRole("button", { name: m.signingOut, exact: true });
  const posts = requestCount(page, "/api/auth/sign-out");

  const rounds = [
    { activate: "Enter", failure: "abort", message: m.connection },
    { activate: "Space", failure: { status: 500, body: "{}" }, message: m.serviceUnavailable },
    { activate: "dblclick", failure: { status: 503, body: "{}" }, message: m.unconfirmed },
    { activate: "click", failure: { status: 503, body: "{}" }, message: m.unconfirmed },
  ] as const;
  for (const { activate, failure, message } of rounds) {
    const held = await holdRequests(page, SIGN_OUT_REQUEST);
    const sent = posts.count;
    const keyboard = activate === "Enter" || activate === "Space";
    if (keyboard) {
      await tabTo(page, button, browserName);
      await page.keyboard.press(activate);
    } else if (activate === "dblclick") await button.dblclick();
    else await button.click();
    await expectPendingButton(pending);
    if (keyboard) {
      expect(await isFocused(pending), `${activate}: focus kept while pending`).toBe(true);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Space");
    } else {
      await pending.click({ force: true });
    }
    await page.waitForTimeout(300);
    expect(posts.count - sent, `${activate}: one request whatever is pressed while pending`).toBe(1);
    await held.release(failure);
    await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
    await expect(button).not.toHaveAttribute("aria-disabled");
    if (keyboard) expect(await isFocused(button), `${activate}: focus still on SIGN OUT after the failure`).toBe(true);
    expect(await sessions("a"), "session kept").toBe(1);
    expect(await currentEmail(page)).toBe(f.a.email);
    expect((await visibleData(page)).A, "still the signed-in page").toBe(true);
  }

  // The user moves on while pending: the failure does not pull the focus back.
  const held = await holdRequests(page, SIGN_OUT_REQUEST);
  await tabTo(page, button, browserName);
  await page.keyboard.press("Enter");
  await expectPendingButton(pending);
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  const movedTo = await focusedElement(page);
  expect(await isFocused(pending), "the user moved the focus away").toBe(false);
  await held.release({ status: 503, body: "{}" });
  await expect(page.getByRole("alert").filter({ hasText: m.unconfirmed })).toBeVisible();
  expect(await focusedElement(page), "focus left where the user put it").toBe(movedTo);

  // Retry with the keyboard (a working network): signed out, nothing of A afterwards.
  await tabTo(page, button, browserName);
  await page.keyboard.press("Enter");
  await page.locator("#login-email").waitFor();
  const signedOut = frames.length;
  expect(await sessions("a")).toBe(0);
  await page.waitForTimeout(1_000);
  expect(aFrames(frames, signedOut)).toEqual([]);
  expect((await visibleData(page)).A).toBe(false);
  await context.close();
});

test("phone panel: keyboard sign-out keeps the focus; Escape while pending returns it to Konto, the late failure leaves it there; sign-out from the panel", async ({ browser, browserName }) => {
  const { context, frames } = await recordingContext(browser, f, { viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(p.home());
  await signIn(page, f.a);
  await page.goto(p.account());
  await formReady(page);
  const m = t("de");
  const opener = page.getByRole("button", { name: dict("de").account, exact: true });
  const panel = page.getByRole("dialog", { name: dict("de").account });
  const panelSignOut = panel.getByRole("button", { name: m.signOut, exact: true });
  const posts = requestCount(page, "/api/auth/sign-out");

  // Keyboard sign-out in the panel, closed with Escape while pending.
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();
  await tabTo(page, panelSignOut, browserName, { max: 10, fromTop: false });
  const held = await holdRequests(page, SIGN_OUT_REQUEST);
  await page.keyboard.press("Enter");
  const panelPending = panel.getByRole("button", { name: m.signingOut, exact: true });
  await expectPendingButton(panelPending);
  expect(await isFocused(panelPending), "focus kept while pending").toBe(true);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  expect(await isFocused(opener), "Escape: focus back on Konto").toBe(true);
  await held.release({ status: 503, body: "{}" });
  await page.waitForTimeout(500);
  expect(await isFocused(opener), "the late failure does not move the focus").toBe(true);
  expect(posts.count).toBe(1);
  expect(await sessions("a"), "session kept").toBe(1);

  // Reopened: the failure is shown; signing out from the panel works.
  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("alert").filter({ hasText: m.unconfirmed })).toBeVisible();
  await panelSignOut.click();
  await page.locator("#login-email").waitFor();
  const signedOut = frames.length;
  expect(await sessions("a")).toBe(0);
  expect(await sessionToken(context)).toBeNull();
  await page.waitForTimeout(1_000);
  expect(aFrames(frames, signedOut)).toEqual([]);
  await context.close();
});

test("independent sessions: another device of A and the staff stay signed in", async ({ browser }) => {
  const one = await recordingContext(browser, f);
  const other = await recordingContext(browser, f);
  const staff = await recordingContext(browser, f);
  const page = await one.context.newPage();
  const device = await other.context.newPage();
  const staffPage = await staff.context.newPage();
  for (const [tab, person] of [[page, f.a], [device, f.a], [staffPage, f.staff]] as const) {
    await tab.goto(p.home());
    await signIn(tab, person);
  }
  expect(await sessions("a")).toBe(2);
  await page.goto(p.account());
  await formReady(page);
  await sidebarSignOut(page).click();
  await page.locator("#login-email").waitFor();
  expect(await sessions("a")).toBe(1);
  expect(await sessions("staff")).toBe(1);
  expect(await currentEmail(device)).toBe(f.a.email);
  expect(await currentEmail(staffPage)).toBe(f.staff.email);
  await device.goto(p.account());
  await formReady(device);
  expect((await visibleData(device)).A).toBe(true);
  for (const c of [one, other, staff]) await c.context.close();
});

test("another tab of the browser follows the sign-out at once; Back / Forward never show A again", async ({ browser }) => {
  const { context, frames } = await recordingContext(browser, f);
  const page = await context.newPage();
  await page.goto(p.home());
  await signIn(page, f.a);
  const other = await context.newPage();
  const otherLoads = documentLoads(other);
  await other.goto(p.account());
  await formReady(other);
  await page.goto(p.home());
  await page.goto(p.account());
  await formReady(page);
  const loadsBefore = otherLoads.length;
  await sidebarSignOut(page).click();
  await page.locator("#login-email").waitFor();
  const signedOut = frames.length;
  await other.locator("#login-email").waitFor({ timeout: 10_000 });
  expect(otherLoads.length - loadsBefore, "the other tab reloaded once").toBe(1);

  // Back / Forward in the signed-out tab: the signed-in pages are not shown again.
  for (let i = 0; i < 2; i++) {
    await page.goBack();
    await page.waitForTimeout(1_500);
    expect((await visibleData(page)).A).toBe(false);
    await page.goForward();
    await page.waitForTimeout(1_500);
    expect((await visibleData(page)).A).toBe(false);
  }
  expect(aFrames(frames, signedOut)).toEqual([]);
  await context.close();
});

test("A → SIGN OUT → B: B sees only B; Back never shows A", async ({ browser }) => {
  const { context, frames } = await recordingContext(browser, f);
  const page = await context.newPage();
  await signInWithForm(page, f.a, p.account());
  expect((await visibleData(page)).A).toBe(true);
  await page.goto(p.home());
  await page.goto(p.account());
  await formReady(page);
  await sidebarSignOut(page).click();
  await page.locator("#login-email").waitFor();
  const signedOut = frames.length;
  await signInWithForm(page, f.b, p.account());
  expect(await visibleData(page)).toEqual({ A: false, B: true });
  for (let i = 0; i < 3; i++) {
    await page.goBack();
    await page.waitForTimeout(1_500);
  }
  expect(aFrames(frames, signedOut)).toEqual([]);
  await context.close();
});

test("server session deleted or cookie removed: the open Account page hides A within the 45 s confirmation", async ({ browser }) => {
  test.setTimeout(180_000);
  for (const how of ["revoke", "cookie"] as const) {
    const { context, frames } = await recordingContext(browser, f);
    const page = await context.newPage();
    await page.goto(p.home());
    await signIn(page, f.a);
    await page.goto(p.account());
    await formReady(page);
    const confirmed = Date.now();
    if (how === "revoke") await fixture.bridge.request("endSessions", { who: "a", how: "revoke" });
    else await context.clearCookies({ name: SESSION_COOKIE });
    const mark = frames.length;
    await page.locator("#login-email").waitFor({ timeout: MAX_AGE_MS + 10_000 });
    const hiddenAt = frames.slice(mark).findIndex((line) => line.includes("A=false"));
    expect(hiddenAt, `${how}: A hidden`).toBeGreaterThanOrEqual(0);
    expect(Date.now() - confirmed, `${how}: within the confirmation's maximum age (+ reload)`).toBeLessThan(MAX_AGE_MS + 5_000);
    expect((await visibleData(page)).A).toBe(false);
    await context.close();
  }
});

test("no BroadcastChannel / localStorage: stale A page hidden within 45 s, its save refused; checks every 30 s, never parallel", async ({ browser }) => {
  test.setTimeout(180_000);
  const { context } = await recordingContext(browser, f, {}, [NO_BROADCAST_CHANNEL, NO_LOCAL_STORAGE]);
  const watched = await context.newPage();
  const checks = sessionChecks(watched);
  const loads = documentLoads(watched);
  await signInWithForm(watched, f.a, p.account());

  // Two periodic checks of the visible page, 27–33 s apart, never two at once.
  await watched.waitForTimeout(2 * INTERVAL_MS * 1.1 + 1_000);
  const starts = checks.checks.map((c) => c.start);
  const gaps = starts.slice(1).map((s, i) => s - starts[i]);
  test.info().annotations.push({ type: "check gaps (ms)", description: JSON.stringify(gaps) });
  expect(gaps.length).toBeGreaterThanOrEqual(2);
  for (const gap of gaps.slice(-2)) {
    expect(gap).toBeGreaterThanOrEqual(INTERVAL_MS * 0.9 - 1_000);
    expect(gap).toBeLessThanOrEqual(INTERVAL_MS * 1.1 + 1_000);
  }
  expect(checks.peak(), "never two checks at once").toBe(1);

  // Another tab signs A out and B in; no channel tells the watched (visible) tab.
  const lastConfirmed = starts[starts.length - 1];
  const other = await context.newPage();
  await other.goto(p.home());
  await fixture.bridge.request("endSessions", { who: "a", how: "revoke" });
  await context.clearCookies({ name: SESSION_COOKIE });
  await signIn(other, f.b);
  const profilesBefore = await fixture.bridge.request("profiles");

  // The stale form of A cannot save for B (if still shown when tried).
  const loadsBefore = loads.length;
  await watched.bringToFront();
  const staleShown = (await visibleData(watched)).A;
  if (staleShown) {
    await watched.locator('form [name="city"]').filter({ visible: true }).fill("Stale-City");
    await watched.getByRole("button", { name: "Änderungen speichern" }).click().catch(() => {});
  }
  test.info().annotations.push({ type: "stale save attempted", description: String(staleShown) });
  await watched.waitForFunction(
    () => !(window as unknown as { __vis: () => { A: boolean } }).__vis().A,
    null,
    { timeout: MAX_AGE_MS + 5_000 },
  );
  const hiddenAfter = Date.now() - lastConfirmed;
  test.info().annotations.push({ type: "hidden after last confirmation (ms)", description: String(hiddenAfter) });
  expect(hiddenAfter, "hidden within the maximum age").toBeLessThanOrEqual(MAX_AGE_MS + 1_500);
  await watched.waitForFunction(() => (window as unknown as { __vis: () => { B: boolean } }).__vis().B, null, {
    timeout: 20_000,
  });
  expect(loads.length - loadsBefore, "one reload").toBe(1);
  expect(await fixture.bridge.request("profiles"), "no profile changed").toEqual(profilesBefore);
  expect(JSON.stringify(profilesBefore)).not.toContain("Stale-City");
  expect(checks.peak()).toBe(1);
  await context.close();
});

test("persistent match=false: one reload, then stays hidden with a retry (no loop)", async ({ browser }) => {
  test.setTimeout(90_000);
  const { context, frames } = await recordingContext(browser, f);
  const page = await context.newPage();
  await page.goto(p.home());
  await signIn(page, f.a);
  await context.route(SESSION_CHECK, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: '{"state":"AUTHORIZED","match":false}' }));
  const loads = documentLoads(page);
  const mark = frames.length;
  await page.goto(p.account());
  await page.waitForTimeout(40_000);
  expect(loads.length, "the navigation and one reload").toBe(2);
  await expect(page.getByRole("button", { name: t("de").retry, exact: true })).toBeVisible();
  expect(aFrames(frames, mark)).toEqual([]);
  await context.close();
});

test("failed check: retries on network changes keep the backoff, one at a time; a click retries at once", async ({ browser }) => {
  test.setTimeout(90_000);
  const { context, frames } = await recordingContext(browser, f);
  const page = await context.newPage();
  await page.goto(p.home());
  await signIn(page, f.a);
  await context.route(SESSION_CHECK, (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: '{"state":"LOAD_FAILED","match":false}' }));
  const checks = sessionChecks(page);
  const mark = frames.length;
  await page.goto(p.account());
  await expect(page.getByText(t("de").checkFailed)).toBeVisible();

  // The browser's own offline / online events (emulated network), every 500 ms for 20 s.
  const start = Date.now();
  while (Date.now() - start < 20_000) {
    await context.setOffline(true);
    await page.waitForTimeout(250);
    await context.setOffline(false);
    await page.waitForTimeout(250);
  }
  const starts = checks.checks.map((c) => c.start);
  const gaps = starts.slice(1).map((s, i) => s - starts[i]);
  test.info().annotations.push({ type: "retry gaps (ms)", description: JSON.stringify(gaps) });
  expect(gaps.every((gap) => gap >= BACKOFF_MS - 250), "spaced by the backoff").toBe(true);
  expect(starts.length).toBeLessThanOrEqual(5); // 20 s: 5 s, then 10 s backoff
  expect(checks.peak(), "one at a time").toBe(1);
  await expect(page.getByRole("button", { name: t("de").retry, exact: true })).toBeVisible();

  // A click ignores the backoff and recovers once the check works again.
  await context.unroute(SESSION_CHECK);
  await page.getByRole("button", { name: t("de").retry, exact: true }).click();
  await formReady(page);
  expect((await visibleData(page)).A).toBe(true);
  expect(aFrames(frames, mark).length, "A shown only after the successful retry").toBeGreaterThan(0);
  await context.close();
});
