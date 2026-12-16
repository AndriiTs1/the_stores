import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import {
  expectRemoved,
  ORIGIN,
  sessionUserId,
  signIn,
  startBridge,
  type Bridge,
  type Cleanup,
  type Customer,
} from "./support/account-session";

/**
 * Account Center geometry for a signed-in customer (local DEV database):
 * one synthetic customer from the bridge, one real sign-in per file and
 * one in-memory session for every locale and viewport.
 *
 *   NODE_ENV=development RUN_ACCOUNT_HTTP_DEV_TESTS=1 RUN_AUTH_THROTTLE_HTTP_DEV_TESTS=1 \
 *     npx playwright test --project=account-chromium --project=account-webkit \
 *       --project=account-firefox --workers=1
 */

const locales = ["de", "fr", "it", "en"] as const;
const widths = [1920, 1440, 1280, 1024] as const;
const phoneWidths = [390, 375, 360] as const;

type Locale = (typeof locales)[number];

const titles: Record<Locale, { account: string; details: string; language: string; order: string }> = {
  de: { account: "Konto", details: "Persönliche Daten", language: "Sprache", order: "Meine Bestellung" },
  fr: { account: "Compte", details: "Informations personnelles", language: "Langue", order: "Ma commande" },
  it: { account: "Account", details: "Dati personali", language: "Lingua", order: "Il mio ordine" },
  en: { account: "Account", details: "Personal details", language: "Language", order: "My order" },
};

test.describe.configure({ mode: "serial" });

test.describe("Account layout for a signed-in customer", () => {
  test.skip(
    process.env.RUN_ACCOUNT_HTTP_DEV_TESTS !== "1",
    "Explicit DEV acceptance required",
  );

  let bridge: Bridge | undefined;
  let customer: Customer | undefined;
  let context: BrowserContext | undefined;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120000);

    bridge = await startBridge();

    [customer] = await bridge.request<Customer[]>("createCustomers", {
      count: 1,
    });

    // The only sign-in of this file; its cookie stays in this context (memory only).
    context = await browser.newContext({
      baseURL: ORIGIN,
      viewport: { width: 1440, height: 900 },
    });

    const page = await context.newPage();

    await signIn(page, customer, "/s/demo/de/account");
    expect(await sessionUserId(page)).toBe(customer.userId);

    await page.close();
  });

  test.afterAll(async () => {
    test.setTimeout(120000);

    let cleanedUp = false;

    try {
      await context?.close();

      if (bridge && customer) {
        const removal = await bridge.request<Cleanup>("cleanup");
        cleanedUp = true;

        expectRemoved(removal, [customer.userId]);
      }
    } finally {
      await bridge?.stop(cleanedUp);
    }
  });

  async function openAccount(locale: Locale, width: number, height = 900) {
    const page = await context!.newPage();

    await page.setViewportSize({ width, height });

    const response = await page.goto(`/s/demo/${locale}/account`);

    expect(response?.status()).toBe(200);
    expect(await sessionUserId(page)).toBe(customer!.userId);
    await expect(page.locator("#login-email")).toHaveCount(0);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);

    await page.evaluate(() => document.fonts.ready);

    return page;
  }

  for (const locale of locales) {
    for (const width of widths) {
      test(`${locale}: Account address geometry at ${width}px`, async () => {
        const page = await openAccount(locale, width);

        try {
          await expectDesktopAccount(page, locale, width);
        } finally {
          await page.close();
        }
      });
    }

    test(`${locale}: Account tablet layout at 768px`, async () => {
      const page = await openAccount(locale, 768, 1024);

      try {
        await expectTabletAccount(page, locale);
      } finally {
        await page.close();
      }
    });

    for (const width of phoneWidths) {
      test(`${locale}: Account phone layout at ${width}px`, async () => {
        const page = await openAccount(locale, width, 844);

        try {
          await expectPhoneAccount(page, locale, width);
        } finally {
          await page.close();
        }
      });
    }
  }
});

const aligned = (a: number, b: number) =>
  expect(Math.abs(a - b)).toBeLessThanOrEqual(2);

async function box(locator: ReturnType<Page["locator"]>) {
  const value = await locator.boundingBox();

  expect(value, "element has a layout box").not.toBeNull();

  return value!;
}

async function horizontalOverflow(page: Page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
}

/** Interactive controls inside `root` that are shorter than 44px or cut off horizontally. */
async function undersizedOrClipped(page: Page, root: string, minimum: number) {
  return page.locator(root).evaluate((element, min) => {
    const problems: string[] = [];
    const controls = element.querySelectorAll<HTMLElement>(
      'a[href], button, input:not([type="hidden"]), select, textarea, [role="combobox"]',
    );

    for (const control of controls) {
      const rect = control.getBoundingClientRect();

      if (rect.width === 0 && rect.height === 0) continue;
      if (getComputedStyle(control).visibility === "hidden") continue;

      const name = control.getAttribute("name") ??
        control.textContent?.trim().slice(0, 30) ?? control.tagName;

      if (rect.height < min - 0.5) problems.push(`short: ${name} ${rect.height}`);
      if (rect.left < -0.5 || rect.right > innerWidth + 0.5) {
        problems.push(`outside: ${name}`);
      }
      if (control.scrollWidth > control.clientWidth + 1 && control.tagName === "A") {
        problems.push(`clipped: ${name}`);
      }
    }

    return problems;
  }, minimum);
}

function personalDetails(page: Page) {
  const firstName = page.locator('input[autocomplete="given-name"]:visible');
  const street = page.locator('input[name="street"]:visible');

  return {
    firstName,
    lastName: page.locator('input[autocomplete="family-name"]:visible'),
    postcode: page.locator('input[name="zip"]:visible'),
    city: page.locator('input[name="city"]:visible'),
    street,
    addressDetails: page.locator('input[autocomplete="address-line2"]:visible'),
    country: page.locator(
      'section:visible input[type="hidden"][name="country"]',
    ).locator("..").locator("button").first(),
    contact: firstName.locator("xpath=ancestor::section[1]"),
    address: street.locator("xpath=ancestor::section[1]"),
  };
}

async function expectSidebar(page: Page, locale: Locale) {
  const aside = page.locator("aside:visible");
  const nav = aside.getByRole("navigation", { name: titles[locale].account });
  const items = nav.locator("li > div");

  await expect(aside).toHaveCount(1);
  await expect(
    aside.getByRole("heading", { name: titles[locale].account, level: 1 }),
  ).toBeVisible();
  await expect(items).toHaveCount(7);
  await expect(items.nth(0)).toHaveAttribute("aria-current", "page");
  await expect(items.nth(0)).toHaveText(titles[locale].details);

  for (let i = 1; i < 7; i++) {
    await expect(items.nth(i)).toHaveAttribute("aria-disabled", "true");
    await expect(items.nth(i)).not.toHaveAttribute("aria-current", "page");
  }

  for (const item of await items.all()) {
    expect((await box(item)).height).toBeGreaterThanOrEqual(43.5);
  }

  const sidebar = await box(aside);

  aligned(sidebar.width, 272);

  const headingStyle = await aside.locator("h1").evaluate((h) => {
    const style = getComputedStyle(h);
    return { size: style.fontSize, weight: style.fontWeight };
  });

  expect(headingStyle).toEqual({ size: "22px", weight: "700" });

  return sidebar;
}

async function expectWorkspace(page: Page, locale: Locale, sidebar: { x: number; width: number }) {
  const heading = page.getByRole("heading", {
    name: titles[locale].details,
    level: 2,
  });
  const form = page.locator("form:visible").filter({
    has: page.locator('input[name="street"]'),
  });
  const card = form.locator("xpath=..");
  const workspace = page.locator("aside:visible + div");

  await expect(heading).toBeVisible();
  await expect(form).toHaveCount(1);

  const title = await box(heading);
  const panel = await box(card);
  const area = await box(workspace);

  // The workspace sits right of the sidebar, without overlap.
  aligned(area.x, sidebar.x + sidebar.width);
  expect(panel.x).toBeGreaterThanOrEqual(sidebar.x + sidebar.width);
  expect(title.x).toBeGreaterThanOrEqual(sidebar.x + sidebar.width);

  // Content width: at most 840px, centred in the workspace, heading on the card edge.
  expect(panel.width).toBeLessThanOrEqual(840.5);
  aligned(panel.x + panel.width / 2, area.x + area.width / 2);
  aligned(title.x, panel.x);
  expect(title.y + title.height).toBeLessThanOrEqual(panel.y);

  const titleStyle = await heading.evaluate((h) => {
    const style = getComputedStyle(h);
    return { size: style.fontSize, weight: style.fontWeight };
  });

  expect(titleStyle).toEqual({ size: "24px", weight: "700" });

  const save = form.getByRole("button", { name: /./ }).last();

  await expect(save).toBeVisible();
  await expect(save).toHaveAttribute("type", "submit");

  return { panel, save };
}

async function expectDesktopAccount(page: Page, locale: Locale, width: number) {
  const f = personalDetails(page);

  await expect(f.firstName).toBeVisible();
  await expect(f.lastName).toBeVisible();
  await expect(f.postcode).toBeVisible();
  await expect(f.city).toBeVisible();
  await expect(f.street).toBeVisible();
  await expect(f.addressDetails).toBeVisible();
  await expect(f.country).toBeVisible();

  const first = await box(f.firstName);
  const last = await box(f.lastName);
  const zip = await box(f.postcode);
  const town = await box(f.city);
  const road = await box(f.street);
  const extra = await box(f.addressDetails);
  const nation = await box(f.country);

  aligned(first.width, last.width);
  aligned(zip.width, town.width);
  aligned(zip.y, town.y);
  aligned(first.y, last.y);
  aligned(nation.width, road.width);
  aligned(road.width, extra.width);
  aligned(nation.x, road.x);
  aligned(road.x, extra.x);

  expect(nation.y).toBeLessThan(zip.y);
  expect(zip.y).toBeLessThan(road.y);
  expect(road.y).toBeLessThan(extra.y);

  const salutations = f.contact.locator("fieldset button[aria-pressed]");
  const email = f.contact.locator('input[name="email"]:visible');
  const phone = f.contact.locator('[class~="group/phone"]:visible');

  await expect(salutations).toHaveCount(2);
  await expect(email).toHaveCount(1);
  await expect(phone).toHaveCount(1);

  for (const field of [
    f.firstName, f.lastName, f.postcode, f.city,
    f.street, f.addressDetails, f.country,
  ]) {
    await expect(field).toHaveCount(1);
  }

  const left = await box(f.contact);
  const right = await box(f.address);
  const mr = await box(salutations.nth(0));
  const ms = await box(salutations.nth(1));
  const mail = await box(email);
  const tel = await box(phone);

  aligned(left.width, right.width);
  aligned(left.y, right.y);

  expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);

  aligned(mr.width, ms.width);
  aligned(mr.y, ms.y);

  aligned(mr.y, nation.y);
  aligned(first.y, zip.y);
  aligned(mail.y, road.y);
  aligned(tel.y, extra.y);

  aligned(mail.width, left.width);
  aligned(tel.width, left.width);
  aligned(nation.width, right.width);

  for (const control of [
    mr, ms, first, last, mail, tel,
    nation, zip, town, road, extra,
  ]) {
    expect(control.height).toBeGreaterThanOrEqual(39.5);
    expect(control.x).toBeGreaterThanOrEqual(0);
    expect(control.x + control.width).toBeLessThanOrEqual(width + 1);
  }

  // Signed-in Account Center: sidebar, workspace and typography.
  const sidebar = await expectSidebar(page, locale);
  const { panel } = await expectWorkspace(page, locale, sidebar);

  for (const control of [mr, nation, first, mail, tel]) {
    expect(control.x).toBeGreaterThanOrEqual(panel.x);
    expect(control.x + control.width).toBeLessThanOrEqual(panel.x + panel.width + 0.5);
  }

  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
}

async function expectTabletAccount(page: Page, locale: Locale) {
  const f = personalDetails(page);

  // The approved desktop grid starts at 768px: sidebar and workspace side by side.
  const sidebar = await expectSidebar(page, locale);
  const { panel, save } = await expectWorkspace(page, locale, sidebar);

  for (const field of [
    f.firstName, f.lastName, f.postcode, f.city,
    f.street, f.addressDetails, f.country,
  ]) {
    await expect(field).toBeVisible();

    const control = await box(field);

    expect(control.x).toBeGreaterThanOrEqual(panel.x);
    expect(control.x + control.width).toBeLessThanOrEqual(panel.x + panel.width + 0.5);
  }

  // Narrow card (< 560px): contact above address, names still side by side.
  const contact = await box(f.contact);
  const address = await box(f.address);
  const first = await box(f.firstName);
  const last = await box(f.lastName);

  expect(address.y).toBeGreaterThanOrEqual(contact.y + contact.height - 1);
  aligned(first.y, last.y);
  aligned(first.width, last.width);

  expect((await box(save)).height).toBeGreaterThanOrEqual(43.5);
  expect(await undersizedOrClipped(page, "aside:visible + div", 44)).toEqual([]);
  expect(await undersizedOrClipped(page, "aside:visible", 44)).toEqual([]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
}

async function expectPhoneAccount(page: Page, locale: Locale, width: number) {
  const t = titles[locale];

  // Below 768px the signed-in Account page shows the account menu (no sidebar).
  await expect(page.locator("aside:visible")).toHaveCount(0);

  const heading = page.getByRole("heading", { name: t.account, level: 1 });
  const language = page.getByRole("heading", { name: t.language, level: 2 });
  const order = page.getByRole("heading", { name: t.order, level: 2 });
  const menu = heading.locator("xpath=following-sibling::div[1]");
  const links = menu.locator("ul a[href]");

  await expect(heading).toBeVisible();
  await expect(language).toBeVisible();
  await expect(order).toBeVisible();
  await expect(links).toHaveCount(7);

  const top = await box(heading);
  const languageBox = await box(language);
  const orderBox = await box(order);
  const firstLink = await box(links.first());
  const content = await box(menu);

  expect(top.y + top.height).toBeLessThanOrEqual(languageBox.y);
  expect(languageBox.y).toBeLessThan(orderBox.y);
  expect(orderBox.y).toBeLessThan(firstLink.y);

  expect(content.x).toBeGreaterThanOrEqual(0);
  expect(content.x + content.width).toBeLessThanOrEqual(width + 0.5);

  for (const link of await links.all()) {
    await expect(link).toBeVisible();
    expect(await link.getAttribute("href")).toContain(`/${locale}/info/`);
  }

  test.info().annotations.push({
    type: "observation",
    description: `${width}px: Personal details fields rendered: ${
      await page.locator('form input[name="street"]:visible').count()
    }`,
  });

  expect(await undersizedOrClipped(page, "main", 44)).toEqual([]);
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(1);
}
