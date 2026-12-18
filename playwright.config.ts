import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests against a running storefront with the seeded demo store:
 *   npm run dev            (and npm run db:seed once)
 *   npm run test:e2e       E2E_BASE_URL=… to test another server
 * Files are *.e2e.ts so Vitest (unit tests) never picks them up.
 * Phone layout (mobile-layout.e2e.ts) also runs in WebKit as an iPhone and in Chromium at 360px.
 */
const MOBILE_LAYOUT = "**/mobile-layout.e2e.ts";
const ACCOUNT_LAYOUT = "**/account-layout.e2e.ts";
const ACCOUNT_ENTRY = "**/account-entry.e2e.ts";
const ACCOUNT_CENTER = "**/account-center.e2e.ts";
const TABLET_HEADER = "**/tablet-header.e2e.ts";
/**
 * SIGN OUT (Stage 3.8d.4): only against the local HTTPS preview of the AUTH branch on customer-auth-test, opt-in,
 * one worker (how to run them: e2e/support/sign-out.ts). The preview's local certificate is accepted in these isolated browser
 * contexts only; the tests first check that the server presents exactly that certificate (E2E_TLS_CA).
 */
const SIGN_OUT = ["**/sign-out*.e2e.ts", "**/customer-platform.e2e.ts"];
const signOutUse = { baseURL: "https://localhost:3200", ignoreHTTPSErrors: true };

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
  },
  projects: [
    {
      name: "admin-staff-chromium",
      testMatch: "**/admin-staff.e2e.ts",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "admin-staff-webkit",
      testMatch: "**/admin-staff.e2e.ts",
      use: { ...devices["Desktop Safari"] },
    },
    {
      name: "admin-staff-firefox",
      testMatch: "**/admin-staff.e2e.ts",
      use: { ...devices["Desktop Firefox"] },
    },
    {
      name: "account-chromium",
      testMatch: ACCOUNT_LAYOUT,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "account-webkit",
      testMatch: ACCOUNT_LAYOUT,
      use: {
        ...devices["Desktop Safari"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "account-firefox",
      testMatch: ACCOUNT_LAYOUT,
      use: {
        ...devices["Desktop Firefox"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "checkout-webkit",
      testMatch: [
        "**/checkout-summary.e2e.ts",
        "**/checkout-email.e2e.ts",
        "**/checkout-postcode.e2e.ts",
        "**/checkout-text.e2e.ts",
        "**/checkout-phone.e2e.ts",
        "**/checkout-validation.e2e.ts",
      ],
      use: {
        ...devices["Desktop Safari"],
        viewport: { width: 1440, height: 900 },
      },
    },
    // Signed-in customers against the DEV database: one project only, so the run stays within the sign-in throttle.
    // No traces, screenshots or videos: they could hold session cookies or the synthetic password.
    {
      name: "account-center-chromium",
      testMatch: ACCOUNT_CENTER,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        trace: "off",
        screenshot: "off",
        video: "off",
      },
    },
    // The Account entry runs in Chromium (project below) and, for geometry and keyboard, also in WebKit and Firefox.
    { name: "account-entry-webkit", testMatch: ACCOUNT_ENTRY, use: { ...devices["Desktop Safari"] } },
    { name: "account-entry-firefox", testMatch: ACCOUNT_ENTRY, use: { ...devices["Desktop Firefox"] } },
    {
      name: "tablet-header-webkit",
      testMatch: TABLET_HEADER,
      use: { ...devices["Desktop Safari"], hasTouch: true },
    },
    {
      name: "tablet-header-firefox",
      testMatch: TABLET_HEADER,
      use: { ...devices["Desktop Firefox"], hasTouch: true },
    },
    { name: "sign-out-chromium", testMatch: SIGN_OUT, use: { ...devices["Desktop Chrome"], ...signOutUse } },
    { name: "sign-out-firefox", testMatch: SIGN_OUT, use: { ...devices["Desktop Firefox"], ...signOutUse } },
    { name: "sign-out-webkit", testMatch: SIGN_OUT, use: { ...devices["Desktop Safari"], ...signOutUse } },
    { name: "chromium", testIgnore: [MOBILE_LAYOUT, ACCOUNT_LAYOUT, ACCOUNT_CENTER, "**/admin-staff.e2e.ts", ...SIGN_OUT], use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: "iphone-webkit", testMatch: MOBILE_LAYOUT, use: { ...devices["iPhone 14"] } },
    {
      name: "chromium-360",
      testMatch: MOBILE_LAYOUT,
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true },
    },
  ],
});
