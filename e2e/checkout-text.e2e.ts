import { expect, test } from "@playwright/test";
import { CHECKOUT_FIELD_LIMITS } from "../src/lib/checkout-limits";
import { errorText } from "../src/lib/validation";

const fields = [
  ["name", "Anna Muster"],
  ["street", "Via Test 10"],
  ["city", "Lugano"],
  ["addressDetails", "Apartment 12"],
] as const;

const locales = ["de", "fr", "it", "en"] as const;

for (const locale of locales) {
  for (const [name, valid] of fields) {
    test(`${locale}: ${name} is never silently truncated`, async ({ page }) => {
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
      await page.goto(`/s/demo/${locale}/checkout`);

      await expect(page).toHaveURL(
        new RegExp(`/s/demo/${locale}/checkout$`),
      );

      const field = page.locator(
        `main input[name="${name}"]`,
      );

      await expect(field).toBeVisible();

      const limit = CHECKOUT_FIELD_LIMITS[name];

      const boundary = valid.padEnd(limit, "a");
      const oversized = boundary + "x";

      expect(boundary).toHaveLength(limit);
      expect(oversized).toHaveLength(limit + 1);

      await field.fill(boundary);
      await field.press("Tab");

      await expect(field).toHaveValue(boundary);

      await expect(field).not.toHaveAttribute(
        "aria-invalid",
        "true",
      );

      console.log(`PASS: ${name} boundary ${limit}`);

      await field.fill("");
      await field.focus();

      await page.keyboard.insertText(oversized);
      await field.press("Tab");

      const actual = await field.inputValue();

      console.log(
        `${name}: expected ${oversized.length}, actual ${actual.length}`,
      );

      expect(
        actual,
        `${name} must not be silently truncated`,
      ).toBe(oversized);

      await expect(field).toHaveAttribute(
        "aria-invalid",
        "true",
      );

      const errorId = await field.getAttribute(
        "aria-describedby",
      );

      expect(errorId).toBeTruthy();

      await expect(
        page.locator(`[id="${errorId}"]`),
      ).toHaveText(errorText("tooLong", locale));

      await field.fill(valid);
      await field.press("Tab");

      await expect(field).toHaveValue(valid);

      await expect(field).not.toHaveAttribute(
        "aria-invalid",
        "true",
      );

      await expect(
        page.locator(`[id="${errorId}"]`),
      ).toBeHidden();

      console.log(`PASS: ${name} oversized value rejected`);
      console.log(`PASS: ${name} corrected value accepted`);
    });
  }
}
