import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  expectRemoved,
  formField,
  ORIGIN,
  sessionUserId,
  signIn,
  signOut,
  startBridge,
  type Cleanup,
  type Customer,
  type Inspection,
  type Isolation,
} from "./support/account-session";

/**
 * Authenticated Account Center acceptance against the local DEV database:
 * two synthetic customers sign in through the real form, customer A saves
 * Personal details, customer B never sees them, and both are removed.
 *
 *   NODE_ENV=development RUN_ACCOUNT_HTTP_DEV_TESTS=1 RUN_AUTH_THROTTLE_HTTP_DEV_TESTS=1 \
 *     npx playwright test --project=account-center-chromium
 *
 * The database side runs in e2e/support/customer-test-bridge.mts (tsx):
 * Playwright loads tests as CommonJS, where the Prisma Client cannot load.
 * Exactly two sign-ins per run (one per customer) stay within the DEV
 * throttle of three sign-in attempts per IP in ten seconds.
 */

const ACCOUNT = "/s/demo/de/account";

const PROFILE_A = {
  firstName: "Anna",
  lastName: "Muster",
  zip: "8001",
  city: "Zürich",
  street: "Bahnhofstrasse 1",
  addressDetails: "Synthetischer Test",
};

test.describe.configure({ mode: "serial" });

test.describe("Account Center authenticated DEV acceptance", () => {
  test.skip(
    process.env.RUN_ACCOUNT_HTTP_DEV_TESTS !== "1",
    "Explicit DEV acceptance required",
  );

  test("customer saves Personal details, isolation and sign-out", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(180000);

    expect(baseURL).toBe(ORIGIN);

    const bridge = await startBridge();
    let cleanedUp = false;

    try {
      const [a, b] = await bridge.request<Customer[]>("createCustomers", {
        count: 2,
      });

      expect(a.userId).not.toBe(b.userId);
      expect(a.email).not.toBe(b.email);

      // C. Anonymous visitors get the sign-in screen and no session.
      await withPage(browser, async (page) => {
        await page.goto(ACCOUNT);

        await expect(page.locator("#login-email")).toBeVisible();
        await expect(formField(page, "firstName")).toHaveCount(0);
        expect(await sessionUserId(page)).toBeNull();
      });

      // A. Customer A signs in through the form and saves Personal details.
      await withPage(browser, async (page) => {
        await signIn(page, a, ACCOUNT);

        expect(await sessionUserId(page)).toBe(a.userId);

        await expect(
          page.getByRole("heading", { name: "Persönliche Daten", level: 2 }),
        ).toBeVisible();
        await expect(formField(page, "email")).toHaveValue(a.email);
        await expect(formField(page, "firstName")).toHaveValue("");

        await page.getByRole("button", { name: "Herr", exact: true }).click();

        for (const [name, value] of Object.entries(PROFILE_A)) {
          await formField(page, name).fill(value);
        }

        const save = page.getByRole("button", { name: "Änderungen speichern" });

        await expect(save).toBeEnabled();
        await save.click();

        await expect(page.getByRole("status"))
          .toHaveText("Änderungen gespeichert.");

        await page.reload();

        for (const [name, value] of Object.entries(PROFILE_A)) {
          await expect(formField(page, name)).toHaveValue(value);
        }

        await expect(
          page.getByRole("button", { name: "Herr", exact: true }),
        ).toHaveAttribute("aria-pressed", "true");

        // E. Sign-out through the existing Better Auth endpoint.
        await signOut(page);

        await page.goto(ACCOUNT);
        await expect(page.locator("#login-email")).toBeVisible();
      });

      // B. The DEV database holds exactly one profile and one default address for A.
      const stateA = await bridge.request<Inspection>("inspectCustomer", {
        userId: a.userId,
      });

      expect(stateA.users).toBe(1);
      expect(stateA.accounts).toBe(1);
      expect(stateA.sessions).toBe(0);
      expect(stateA.profiles).toHaveLength(1);

      const [profile] = stateA.profiles;

      expect(profile).toMatchObject({
        userId: a.userId,
        firstName: PROFILE_A.firstName,
        lastName: PROFILE_A.lastName,
        salutation: "mr",
        phone: null,
      });

      expect(profile.addresses).toEqual([{
        country: "CH",
        zip: PROFILE_A.zip,
        city: PROFILE_A.city,
        street: PROFILE_A.street,
        addressDetails: PROFILE_A.addressDetails,
        isDefault: true,
      }]);

      // D. Customer B starts empty and never sees A's details.
      await withPage(browser, async (page) => {
        await signIn(page, b, ACCOUNT);

        expect(await sessionUserId(page)).toBe(b.userId);

        await expect(formField(page, "email")).toHaveValue(b.email);

        for (const name of Object.keys(PROFILE_A)) {
          await expect(formField(page, name)).toHaveValue("");
        }

        await expect(
          page.getByRole("button", { name: "Herr", exact: true }),
        ).toHaveAttribute("aria-pressed", "false");

        const html = await page.content();

        expect(html).not.toContain(a.email);
        expect(html).not.toContain(PROFILE_A.lastName);
        expect(html).not.toContain(PROFILE_A.street);

        await signOut(page);
      });

      const stateB = await bridge.request<Inspection>("inspectCustomer", {
        userId: b.userId,
      });

      expect(stateB.profiles).toHaveLength(0);
      expect(stateB.sessions).toBe(0);

      expect(await bridge.request<Isolation>("inspectIsolation")).toEqual([
        { userId: a.userId, profiles: 1, addresses: 1, foreignAddresses: 0 },
        { userId: b.userId, profiles: 0, addresses: 0, foreignAddresses: 0 },
      ]);

      // F. Removal of both customers leaves nothing behind.
      const removal = await bridge.request<Cleanup>("cleanup");
      cleanedUp = true;

      expectRemoved(removal, [a.userId, b.userId]);
    } finally {
      await bridge.stop(cleanedUp);
    }
  });
});

async function withPage(
  browser: Browser,
  run: (page: Page) => Promise<void>,
) {
  // A fresh context per customer: no cookies are shared or stored.
  const context = await browser.newContext({
    baseURL: ORIGIN,
    viewport: { width: 1440, height: 900 },
  });

  try {
    await run(await context.newPage());
  } finally {
    await context.close();
  }
}
