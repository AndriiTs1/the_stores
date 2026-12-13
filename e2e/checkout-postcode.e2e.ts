import { expect, test } from "@playwright/test";

test("postcode is never silently truncated", async ({ page }) => {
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

  const zip = page.locator('main input[name="zip"]');

  await expect(zip).toBeVisible();

  await zip.fill("6900");
  await zip.press("Tab");

  await expect(zip).toHaveValue("6900");

  await expect(zip).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );

  console.log("PASS: Four-digit postcode accepted");

  await zip.fill("");
  await zip.focus();

  await page.keyboard.insertText("22100");
  await zip.press("Tab");

  const actual = await zip.inputValue();

  console.log("Expected postcode: 22100");
  console.log(`Actual postcode: ${actual}`);

  expect(
    actual,
    "Postcode must not be silently truncated",
  ).toBe("22100");

  await expect(zip).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  await expect(
    page.getByText(
      "The postcode has exactly 4 digits.",
      { exact: true },
    ),
  ).toBeVisible();

  await zip.fill("6900");
  await zip.press("Tab");

  await expect(zip).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );

  console.log("PASS: Oversized postcode rejected");
  console.log("PASS: Corrected postcode accepted");
});
