import { expect, test } from "@playwright/test";
import { CHECKOUT_FIELD_LIMITS } from "../src/lib/checkout-limits";

test("oversized email is not silently truncated", async ({ page }) => {
  const base = "/s/demo/en";

  await page.setViewportSize({
    width: 1440,
    height: 900,
  });

  await page.goto(`${base}/p/windjacke-ridge`);

  await page.getByRole("main").getByRole("button", {
    name: "Add to cart",
    exact: true,
  }).click();

  await page.waitForURL(`${base}/cart`);
  await page.goto(`${base}/checkout`);

  const email = page.locator('main input[name="email"]');

  await expect(email).toBeVisible();

  const suffix =
    "@" + "b".repeat(63) + "." +
    "c".repeat(63) + ".com";

  const boundary =
    "a".repeat(
      CHECKOUT_FIELD_LIMITS.email - suffix.length,
    ) + suffix;

  const oversized = boundary + "x";

  expect(boundary).toHaveLength(
    CHECKOUT_FIELD_LIMITS.email,
  );

  expect(oversized).toHaveLength(
    CHECKOUT_FIELD_LIMITS.email + 1,
  );

  await email.fill(boundary);
  await email.press("Tab");

  await expect(email).toHaveValue(boundary);

  await expect(email).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );

  console.log("PASS: Exact email boundary accepted");

  await email.fill("");
  await email.focus();

  await page.keyboard.insertText(oversized);
  await email.press("Tab");

  const actual = await email.inputValue();

  console.log(
    `Expected length: ${oversized.length}`,
  );

  console.log(
    `Actual length: ${actual.length}`,
  );

  expect(
    actual,
    "Email must not be silently truncated",
  ).toBe(oversized);

  await expect(email).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  await expect(
    page.getByText("Too long.", { exact: true }),
  ).toBeVisible();

  await email.fill("customer@example.com");
  await email.press("Tab");

  await expect(email).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );

  console.log("PASS: Oversized email rejected");
  console.log("PASS: Corrected email accepted");
});
