import { expect, test, type Page } from "@playwright/test";

/**
 * Anonymous Account entry (UI.05): sign-in and the registration preview share one geometry.
 * Needs `npm run dev` (registration is shown only in local development) and the seeded demo store.
 * Nothing is ever submitted: every /api request is aborted and counted.
 */

const locales = ["de", "fr"] as const;
const viewports = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
  { width: 320, height: 568 },
] as const;

async function openEntry(page: Page, locale: string) {
  const api: string[] = [];
  await page.route("**/api/**", (route) => {
    api.push(route.request().url());
    return route.abort();
  });
  const response = await page.goto(`/s/demo/${locale}/account`);
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("tab").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return api;
}

const geometry = (page: Page) =>
  page.evaluate(() => {
    const box = (el: Element | null | undefined) => {
      const b = el!.getBoundingClientRect();
      return { x: b.x, y: b.y + scrollY, width: b.width, height: b.height };
    };
    const panel = [...document.querySelectorAll("[role=tabpanel]")].find(
      (p) => !(p as HTMLElement).inert,
    )!;
    return {
      heading: box(document.getElementById("account-entry-title")),
      tabs: box(document.querySelector("[role=tablist]")),
      card: box(panel.firstElementChild),
      first: box(panel.querySelector("input:not([type=hidden])")),
      overflowX:
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    };
  });

for (const viewport of viewports) {
  for (const locale of locales) {
    test(`${locale} ${viewport.width}x${viewport.height}: switching keeps the geometry`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const api = await openEntry(page, locale);

      const login = await geometry(page);
      await page.getByRole("tab").nth(1).click();
      const register = await geometry(page);

      for (const key of ["heading", "tabs", "card", "first"] as const) {
        expect(Math.abs(register[key].y - login[key].y), key).toBeLessThanOrEqual(0.5);
        expect(Math.abs(register[key].x - login[key].x), key).toBeLessThanOrEqual(0.5);
      }
      // Tall screens keep one card outline; short ones (landscape, 320x568) let the card follow its form.
      if (viewport.height >= 700) {
        expect(Math.abs(register.card.height - login.card.height)).toBeLessThanOrEqual(0.5);
      }
      expect(login.card.width).toBeLessThanOrEqual(450.5);
      expect(login.overflowX || register.overflowX).toBe(false);

      if (viewport.width >= 1280 && viewport.height >= 800) {
        expect(register.card.y + register.card.height).toBeLessThanOrEqual(viewport.height);
      }
      expect(api).toEqual([]);
    });
  }
}

test("tabs follow the keyboard pattern and hide the inactive form", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openEntry(page, "en");

  const [signIn, create] = [page.getByRole("tab").nth(0), page.getByRole("tab").nth(1)];
  await expect(page.getByRole("tablist")).toHaveAttribute("aria-label", "Account access");
  await expect(signIn).toHaveAttribute("tabindex", "0");
  await expect(create).toHaveAttribute("tabindex", "-1");

  await signIn.focus();
  await page.keyboard.press("ArrowRight");
  await expect(create).toBeFocused();
  await expect(create).toHaveAttribute("aria-selected", "true");

  const panel = page.locator(`#${await create.getAttribute("aria-controls")}`);
  await expect(panel).toHaveAttribute("aria-labelledby", (await create.getAttribute("id"))!);

  await page.keyboard.press("Home");
  await expect(signIn).toBeFocused();
  await page.keyboard.press("End");
  await expect(create).toBeFocused();

  // One tab stop for the tab list, then straight into the visible form; never into the hidden one.
  await page.keyboard.press("Tab");
  await expect(page.locator("#register-firstName")).toBeFocused();
  expect(await page.locator("#login-email").evaluate((el) => !!el.closest("[inert]"))).toBe(true);
});

test("registration validates locally and never sends anything", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") sent.push(`${request.method()} ${request.url()}`);
  });
  const api = await openEntry(page, "en");
  await page.getByRole("tab", { name: "Create account" }).click();

  const form = page.locator("form:has(#register-email)");
  await form.getByRole("button", { name: "Create account" }).click();
  await expect(form.getByRole("alert")).toHaveCount(5);
  await expect(page.locator("#register-firstName")).toBeFocused();

  await page.fill("#register-firstName", "Synthetic");
  await page.fill("#register-lastName", "Tester");
  await page.fill("#register-email", "synthetic@example.invalid");
  await page.fill("#register-password", "short");
  await form.getByRole("button", { name: "Create account" }).click();
  await expect(page.locator("#register-password-error")).toBeVisible();
  await expect(page.locator("#register-password")).toHaveAttribute(
    "aria-describedby",
    "register-password-hint register-password-error",
  );

  await page.fill("#register-password", "synthetic-long-password");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Create account" }).click();
  await expect(form.getByRole("alert")).toHaveCount(0);
  await expect(form.getByRole("status")).toContainText("No account has been created");

  expect(sent).toEqual([]);
  expect(api).toEqual([]);
});

test("internal employee sign-in is unchanged by the customer entry", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("#login-email")).toBeVisible();
  await expect(page.locator("#login-password")).toBeVisible();
  await expect(page.getByRole("tablist")).toHaveCount(0);
});
