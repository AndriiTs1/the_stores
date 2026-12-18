import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  dict,
  expectNoHorizontalScroll,
  expectPendingButton,
  expectPreviewCertificate,
  focusedElement,
  holdRequests,
  isFocused,
  LOCALES,
  PANEL_ACCOUNT_LINK,
  paths,
  requestCount,
  SESSION_CHECK,
  SIGN_OUT_REQUEST,
  sessionToken,
  signIn,
  skipUnlessSignOutRun,
  startSignOutFixture,
  t,
  tabTo,
  visibilityRecorder,
  visibleData,
  type Fixture,
} from "./support/sign-out";

/**
 * Stage 3.8d.4, SIGN OUT visual acceptance: 1440 / 768 / 390 / 360 px × DE / FR / IT / EN, in the project's
 * browser (sign-out-chromium / -firefox / -webkit). Signed in, guest, the phone's Konto panel, sign-out
 * pending / failed / retried, the session check and its failure; no stale personal data, no horizontal scroll,
 * named and reachable buttons, keyboard focus and its return. Screenshots go to the test's output folder.
 * Opt-in only: how to run them in e2e/support/sign-out.ts.
 */
skipUnlessSignOutRun();
test.describe.configure({ mode: "serial" });

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 780 },
] as const;

let fixture: Awaited<ReturnType<typeof startSignOutFixture>>;
let f: Fixture;

test.beforeAll(async () => {
  await expectPreviewCertificate();
  fixture = await startSignOutFixture();
  f = fixture.f;
});

test.afterAll(async () => {
  await fixture?.stop();
});

async function shot(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

/** A button: shown, named, enabled, inside the viewport's width, at least 24 × 24 px (WCAG 2.2 target size). */
async function expectUsableButton(button: Locator, name: string, viewportWidth: number) {
  await expect(button).toBeVisible();
  await expect(button).toBeEnabled();
  await expect(button).toHaveAccessibleName(name);
  // Inside the viewport once settled (the panel slides in from the right).
  await expect.poll(async () => {
    const box = await button.boundingBox();
    return !!box && box.x >= 0 && box.x + box.width <= viewportWidth;
  }, { message: `${name}: inside the viewport`, timeout: 5_000 }).toBe(true);
  const box = (await button.boundingBox())!;
  expect(box.width, `${name}: width`).toBeGreaterThanOrEqual(24);
  expect(box.height, `${name}: height`).toBeGreaterThanOrEqual(24);
}


for (const viewport of VIEWPORTS) {
  const phone = viewport.width < 768;

  test(`${viewport.width}px: signed in, sign-out states and guest in 4 languages`, async ({ page, context, browserName }) => {
    test.setTimeout(300_000);
    await fixture.bridge.request("resetSessions");
    await page.setViewportSize(viewport);
    // Every change of what is visible, in every frame of every document (streamed out, survives reloads).
    const frames: string[] = [];
    await context.exposeBinding("__report", (_source, line: string) => void frames.push(line));
    await context.addInitScript(visibilityRecorder(f));
    const p = paths(f);
    const prefix = `${viewport.width}`;

    await page.goto(p.home());
    await signIn(page, f.a);

    for (const l of LOCALES) {
      const m = t(l);

      // The session check: a status, A's data hidden, until the server confirms the session.
      const check = await holdRequests(page, SESSION_CHECK);
      await page.goto(p.account(l));
      await expect(page.getByText(m.checking)).toBeVisible();
      expect((await visibleData(page)).A, `${l}: A hidden while checking`).toBe(false);
      await expectNoHorizontalScroll(page);
      if (l === "de") await shot(page, `${prefix}-${l}-checking`);
      await check.release("continue");
      await page.locator('[data-form-ready="true"]').waitFor();
      expect((await visibleData(page)).A, `${l}: A shown once confirmed`).toBe(true);
      await expectNoHorizontalScroll(page);
      await shot(page, `${prefix}-${l}-signed-in`);

      // Where SIGN OUT sits: the Account menu (wide), the bottom of the page (phone); named, usable.
      const pageSignOut = page.getByRole("main").getByRole("button", { name: m.signOut, exact: true })
        .or(page.locator("aside").getByRole("button", { name: m.signOut, exact: true }));
      await expect(pageSignOut).toHaveCount(1);
      await pageSignOut.scrollIntoViewIfNeeded();
      await expectUsableButton(pageSignOut, m.signOut, viewport.width);

      // Keyboard: reached with Tab from the top of the page; Enter starts the sign-out (held: pending). The focus
      // stays on the button; Enter and Space while pending send nothing more (the mouse: sign-out.e2e.ts); a 503
      // shows the error and the focus is still on the button, ready for a retry.
      const presses = await tabTo(page, pageSignOut, browserName);
      const held = await holdRequests(page, SIGN_OUT_REQUEST);
      const posts = requestCount(page, "/api/auth/sign-out");
      await page.keyboard.press("Enter");
      const pending = page.getByRole("button", { name: m.signingOut, exact: true });
      await expect(pending).toBeVisible();
      await expectPendingButton(pending);
      expect(await isFocused(pending), `${l}: focus kept while pending`).toBe(true);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Space");
      await page.waitForTimeout(300);
      expect(posts.count, `${l}: one request for repeated activations`).toBe(1);
      if (l === "de") await shot(page, `${prefix}-${l}-signing-out`);
      await held.release({ status: 503, body: '{"code":"SIGN_OUT_UNCONFIRMED"}' });
      const alert = page.getByRole("alert").filter({ hasText: m.unconfirmed });
      await expect(alert).toBeVisible();
      await expect(pageSignOut).toBeEnabled();
      await expect(pageSignOut).not.toHaveAttribute("aria-disabled");
      const describedBy = await pageSignOut.getAttribute("aria-describedby");
      expect(describedBy && (await alert.getAttribute("id")) === describedBy, `${l}: error tied to the button`).toBe(true);
      expect(await fixture.bridge.request<number>("sessions", { who: "a" }), `${l}: session kept after a failed sign-out`).toBe(1);
      const focusAfter = await focusedElement(page);
      test.info().annotations.push({
        type: `${l} keyboard`,
        description: `sign-out reached with ${presses} Tab presses; focus after the failure: ${focusAfter}`,
      });
      expect(await isFocused(pageSignOut), `${l}: focus still on SIGN OUT after the failure (${focusAfter})`).toBe(true);
      await expectNoHorizontalScroll(page);
      await shot(page, `${prefix}-${l}-sign-out-failed`);

      if (phone) {
        // The Konto panel: opened from the bottom bar, focus inside, SIGN OUT under "Mein Konto".
        await page.reload();
        await page.locator('[data-form-ready="true"]').waitFor();
        const opener = page.getByRole("button", { name: dict(l).account, exact: true });
        await opener.focus();
        await page.keyboard.press("Enter");
        const panel = page.getByRole("dialog", { name: dict(l).account });
        await expect(panel).toBeVisible();
        expect(await panel.evaluate((el) => el.contains(document.activeElement)), `${l}: focus moved into the panel`).toBe(true);
        await expect(panel.getByRole("link", { name: PANEL_ACCOUNT_LINK[l], exact: true })).toBeVisible();
        const panelSignOut = panel.getByRole("button", { name: m.signOut, exact: true });
        await expectUsableButton(panelSignOut, m.signOut, viewport.width);
        await tabTo(page, panelSignOut, browserName, { max: 10, fromTop: false }); // inside the panel, by keyboard
        const order = await panel.evaluate((el, [link, out]) => {
          const all = [...el.querySelectorAll("a, button")].map((n) => n.textContent?.trim());
          return [all.indexOf(link), all.indexOf(out)];
        }, [PANEL_ACCOUNT_LINK[l], m.signOut]);
        expect(order[0] >= 0 && order[1] === order[0] + 1, `${l}: SIGN OUT right after My account`).toBe(true);
        await expectNoHorizontalScroll(page);
        await shot(page, `${prefix}-${l}-panel`);

        // Pending and failure inside the panel (network lost), by keyboard: the focus stays on the button.
        const panelHeld = await holdRequests(page, SIGN_OUT_REQUEST);
        await page.keyboard.press("Enter");
        const panelPending = panel.getByRole("button", { name: m.signingOut, exact: true });
        await expectPendingButton(panelPending);
        expect(await isFocused(panelPending), `${l}: panel, focus kept while pending`).toBe(true);
        if (l === "de") await shot(page, `${prefix}-${l}-panel-signing-out`);
        await panelHeld.release("abort");
        await expect(panel.getByRole("alert").filter({ hasText: m.connection })).toBeVisible();
        await expect(panelSignOut).toBeEnabled();
        expect(await isFocused(panelSignOut), `${l}: panel, focus still on SIGN OUT after the failure`).toBe(true);
        await shot(page, `${prefix}-${l}-panel-sign-out-failed`);

        // Escape closes the panel and gives the focus back to the bottom bar's Konto.
        await page.keyboard.press("Escape");
        await expect(panel).toBeHidden();
        expect(await isFocused(opener), `${l}: focus back on the opener`).toBe(true);
      }

      // The session check fails: hidden, with the reason and a retry; the retry shows A again.
      await page.route(SESSION_CHECK, (route) =>
        route.fulfill({ status: 503, contentType: "application/json", body: '{"state":"LOAD_FAILED","match":false}' }));
      await page.goto(p.account(l));
      await expect(page.getByText(m.checkFailed)).toBeVisible();
      const retry = page.getByRole("button", { name: m.retry, exact: true });
      await expectUsableButton(retry, m.retry, viewport.width);
      expect((await visibleData(page)).A, `${l}: A hidden when unconfirmed`).toBe(false);
      await expectNoHorizontalScroll(page);
      if (l === "de" || phone) await shot(page, `${prefix}-${l}-check-failed`);
      await page.unroute(SESSION_CHECK);
      await tabTo(page, retry, browserName);
      await page.keyboard.press("Enter");
      await page.locator('[data-form-ready="true"]').waitFor();
      expect((await visibleData(page)).A, `${l}: retry shows A again`).toBe(true);
    }

    // The real sign-out (retry after the failures above): a fresh guest page, A's session gone.
    const token = await sessionToken(context);
    await page.goto(p.account("de"));
    await page.locator('[data-form-ready="true"]').waitFor();
    const signOut = page.getByRole("main").getByRole("button", { name: t("de").signOut, exact: true })
      .or(page.locator("aside").getByRole("button", { name: t("de").signOut, exact: true }));
    await signOut.click();
    await page.locator("#login-email").waitFor();
    const signedOut = frames.length;
    expect(await fixture.bridge.request<boolean>("sessionExists", { token })).toBe(false);
    expect(await sessionToken(context)).toBeNull();

    // Guest, in every language: the sign-in form, no SIGN OUT, nothing of A.
    for (const l of LOCALES) {
      await page.goto(p.account(l));
      await page.locator("#login-email").waitFor();
      await expect(page.getByRole("button", { name: t(l).signOut, exact: true })).toHaveCount(0);
      expect((await visibleData(page)).A, `${l}: guest sees nothing of A`).toBe(false);
      await expectNoHorizontalScroll(page);
      await shot(page, `${prefix}-${l}-guest`);
      if (phone) {
        await page.getByRole("button", { name: dict(l).account, exact: true }).click();
        const panel = page.getByRole("dialog", { name: dict(l).account });
        await expect(panel).toBeVisible();
        await expect(panel.getByRole("button", { name: t(l).signOut, exact: true })).toHaveCount(0);
        if (l === "de") await shot(page, `${prefix}-${l}-guest-panel`);
        await page.keyboard.press("Escape");
      }
    }

    // Nothing of A in any frame of any document after the sign-out.
    expect(frames.slice(signedOut).filter((line) => line.includes("A=true"))).toEqual([]);
  });
}
