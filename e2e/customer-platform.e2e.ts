import { expect, test, type Page } from "@playwright/test";
import {
  dict,
  expectNoHorizontalScroll,
  expectPreviewCertificate,
  LOCALES,
  recordingContext,
  sessionToken,
  signInWithForm,
  skipUnlessSignOutRun,
  startSignOutFixture,
  t,
  visibleData,
  type Fixture,
  type Locale,
} from "./support/sign-out";

/**
 * OUT-UI-01 + AUTH on one platform (ADR-INDEX-022): the shared wishlist across stores, one customer bottom bar and
 * header for platform and store pages (320 … 1440 px × DE / FR / IT / EN), and the account — sign-in, personal data,
 * SIGN OUT — on platform pages too. Same opt-in, preview and synthetic data as the SIGN OUT tests (a main store with
 * two products and an Outlet store with two); how to run them: e2e/support/sign-out.ts.
 */
skipUnlessSignOutRun();
test.describe.configure({ mode: "serial", timeout: 300_000 });

const WIDTHS = [320, 360, 390, 430, 768, 1024, 1440] as const;
/** The account panel's guest entry (components/account-panel-entry.tsx). */
const PANEL_LOGIN: Record<Locale, string> = { de: "Anmelden", fr: "Se connecter", it: "Accedi", en: "Sign in" };

let fixture: Awaited<ReturnType<typeof startSignOutFixture>>;
let f: Fixture;

test.beforeAll(async () => {
  await expectPreviewCertificate();
  fixture = await startSignOutFixture({ wishlistCatalog: true });
  f = fixture.f;
});

test.afterAll(async () => {
  await fixture?.stop();
});

const bottomBar = (page: Page) => page.locator("nav.fixed.bottom-0");
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`) });

/** The four products of the scenario: two of the main store, two of the Outlet store. */
function products() {
  const main = [{ storeSlug: f.store.slug, slug: f.product.slug }, ...f.catalog.filter((p) => p.storeSlug === f.store.slug)];
  const outlet = f.catalog.filter((p) => p.storeSlug === f.outlet.slug);
  expect(main).toHaveLength(2);
  expect(outlet).toHaveLength(2);
  return [...main, ...outlet];
}

/** The red count on the bar's Wishlist tab (0 when none is shown). */
async function badge(page: Page) {
  const count = bottomBar(page).locator('a[href$="/wishlist"] span.bg-accent');
  return (await count.count()) ? Number(await count.textContent()) : 0;
}

test("shared wishlist: two products of the main store and two of the Outlet together, one counter", async ({ browser }) => {
  const { context } = await recordingContext(browser, f, { viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const d = dict("de");

  for (const product of products()) {
    await page.goto(`/s/${product.storeSlug}/de/p/${product.slug}`);
    await page.getByRole("main").getByRole("button", { name: d.wishlistAdd, exact: true }).first().click();
    await expect(page.getByRole("main").getByRole("button", { name: d.wishlistRemove, exact: true }).first()).toBeVisible();
  }
  // The counter of the bar (phone) on a store page and on a platform page: the four the wishlist shows.
  await expect.poll(() => badge(page)).toBe(4);
  await page.goto("/de/outlet");
  await expect.poll(() => badge(page)).toBe(4);

  // The shared wishlist: both stores, four cards, linked into their stores.
  await bottomBar(page).locator('a[href="/de/wishlist"]').click();
  await page.waitForURL("**/de/wishlist");
  await expect(page.locator("main section")).toHaveCount(2);
  await expect(page.locator("main section").filter({ hasText: f.outlet.name })).toHaveCount(1);
  const links = page.locator('main section a[href*="/p/"]');
  await expect(links).toHaveCount(4);
  const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")));
  expect(hrefs.filter((h) => h?.startsWith(`/s/${f.store.slug}/`))).toHaveLength(2);
  expect(hrefs.filter((h) => h?.startsWith(`/s/${f.outlet.slug}/`))).toHaveLength(2);
  await expectNoHorizontalScroll(page);
  await shot(page, "wishlist-four");

  // Removing one updates the page and the counter at once; a reload keeps the rest.
  await page.locator("main section").last().getByRole("button", { name: d.wishlistRemove, exact: true }).first().click();
  await expect(page.locator('main section a[href*="/p/"]')).toHaveCount(3);
  await expect.poll(() => badge(page)).toBe(3);
  await page.reload();
  await expect(page.locator('main section a[href*="/p/"]')).toHaveCount(3);
  await expect.poll(() => badge(page)).toBe(3);

  // The desktop header shows the same count, on a store page too.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/s/${f.store.slug}/de`);
  await expect(page.locator(`header a[href="/de/wishlist"]`)).toHaveAttribute("aria-label", d.wishlistLabel.replace("{n}", "3"));
  await context.close();
});

test("one bottom bar and header on platform and store pages: 7 widths × 4 languages", async ({ browser }) => {
  const pages = (l: Locale) => [
    { name: "platform-outlet", path: `/${l}/outlet`, tab: null, title: true },
    { name: "platform-wishlist", path: `/${l}/wishlist`, tab: "wishlist", title: true },
    { name: "platform-sell", path: `/${l}/sell`, tab: "sell", title: true },
    { name: "platform-account", path: `/${l}/account`, tab: "account", title: false },
    { name: "store-home", path: `/s/${f.store.slug}/${l}`, tab: "start", title: false },
    { name: "store-categories", path: `/s/${f.store.slug}/${l}/categories`, tab: "categories", title: true },
    { name: "store-product", path: `/s/${f.store.slug}/${l}/p/${f.product.slug}`, tab: "start", title: true },
    { name: "outlet-home", path: `/s/${f.outlet.slug}/${l}`, tab: "start", title: false },
    { name: "store-cart", path: `/s/${f.store.slug}/${l}/cart`, tab: null, title: true },
  ];
  for (const width of WIDTHS) {
    const { context } = await recordingContext(browser, f, { viewport: { width, height: width < 768 ? 800 : 900 } });
    const page = await context.newPage();
    for (const l of LOCALES) {
      for (const { name, path, tab, title } of pages(l)) {
        const response = await page.goto(path);
        expect(response?.status(), `${width} ${l} ${name}`).toBe(200);
        await expectNoHorizontalScroll(page);
        await expect(page.locator(".brand-logo").first()).toBeVisible();
        if (title) await expect(page.locator("h1.page-title").first()).toBeVisible();
        if (name === "platform-outlet") {
          // One-word store names on the Outlet cards stay whole (no word broken across lines).
          const broken = await page.locator("main article a > span:first-child").evaluateAll((spans) =>
            spans
              .filter((el) => !/\s/.test(el.textContent?.trim() ?? ""))
              .filter((el) => el.getBoundingClientRect().height > parseFloat(getComputedStyle(el).lineHeight) * 1.5)
              .map((el) => el.textContent?.trim()));
          expect(broken, `${width} ${l}: store names broken across lines`).toEqual([]);
        }
        const bar = bottomBar(page);
        if (width < 768) {
          await expect(bar).toBeVisible();
          const hrefs = await bar.locator("a").evaluateAll((all) => all.map((a) => a.getAttribute("href")));
          expect(hrefs, `${width} ${l} ${name}: four links (Account opens the panel)`).toHaveLength(4);
          for (const href of hrefs) expect(href, `${l} kept`).toMatch(new RegExp(`/${l}(/|$)`));
          expect(hrefs).toContain(`/${l}/wishlist`);
          await expect(bar.getByRole("button", { name: dict(l).account, exact: true })).toBeVisible();
          const current = bar.locator('[aria-current="page"]');
          if (tab && tab !== "account") await expect(current).toHaveCount(1);
          if (!tab) await expect(current).toHaveCount(0);
        } else {
          await expect(bar).toBeHidden();
        }
        if (l === "de" || width === 390) await shot(page, `${width}-${l}-${name}`);
      }
      // The account panel: the same sign-in entry on a platform and on a store page (phones).
      if (width < 768) {
        for (const path of [`/${l}/outlet`, `/s/${f.outlet.slug}/${l}`]) {
          await page.goto(path);
          await bottomBar(page).getByRole("button", { name: dict(l).account, exact: true }).click();
          const panel = page.getByRole("dialog", { name: dict(l).account });
          await expect(panel.getByRole("link", { name: PANEL_LOGIN[l], exact: true })).toBeVisible();
          // Settled before the picture (the panel slides in from the right).
          await expect.poll(async () => (await panel.boundingBox())?.x ?? -1).toBeGreaterThanOrEqual(0);
          await expect.poll(async () => { const box = await panel.boundingBox(); return box ? box.x + box.width : 0; })
            .toBeLessThanOrEqual(width + 1);
          if (width === 390) await shot(page, `${width}-${l}-panel-${path.startsWith("/s/") ? "store" : "platform"}`);
          await page.keyboard.press("Escape");
          await expect(panel).toBeHidden();
        }
      }
    }
    await context.close();
  }
});

test("account on platform pages: sign in, personal data, SIGN OUT from the panel, nothing stale", async ({ browser }) => {
  await fixture.bridge.request("resetSessions");
  const { context, frames } = await recordingContext(browser, f, { viewport: { width: 390, height: 844 } });
  const page = await context.newPage();

  // Sign in on the platform's own Account page: back to it, the personal data confirmed and shown.
  await signInWithForm(page, f.a, "/de/account");
  await page.waitForURL("**/de/account");
  expect((await visibleData(page)).A).toBe(true);
  expect(await fixture.bridge.request<number>("sessions", { who: "a" })).toBe(1);

  // On another platform page the panel shows the signed-in entry; SIGN OUT there.
  await page.goto("/de/outlet");
  await bottomBar(page).getByRole("button", { name: dict("de").account, exact: true }).click();
  const panel = page.getByRole("dialog", { name: dict("de").account });
  await expect(panel.getByRole("link", { name: "Mein Konto", exact: true })).toBeVisible();
  await panel.getByRole("button", { name: t("de").signOut, exact: true }).click();
  await page.waitForURL("**/de/account");
  await page.locator("#login-email").waitFor();
  const signedOut = frames.length;
  expect(await fixture.bridge.request<number>("sessions", { who: "a" })).toBe(0);
  expect(await sessionToken(context)).toBeNull();
  for (let i = 0; i < 2; i++) await page.goBack();
  await page.waitForTimeout(1_500);
  expect(frames.slice(signedOut).filter((line) => line.includes("A=true"))).toEqual([]);
  await context.close();
});
