import { expect, test, type Page } from "@playwright/test";
import { getEuropeanPhoneCountries } from "../src/lib/phone-market";

const base = "/s/demo/en";

const phone = (page: Page) =>
  page.locator('main input[name="phone"][type="tel"]');

const trigger = (page: Page) =>
  page.getByRole("main").getByRole("button", {
    name: /^Phone country code:/,
  });

const dialog = (page: Page) =>
  page.getByRole("dialog", {
    name: "Phone country code",
    exact: true,
  });

const search = (page: Page) =>
  dialog(page).getByRole("searchbox");

async function openCheckout(page: Page) {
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

  await expect(trigger(page)).toBeVisible();
  await expect(phone(page)).toBeVisible();
}

async function selectCountry(
  page: Page,
  name: string,
  code: string,
) {
  await trigger(page).click();

  await expect(dialog(page)).toBeVisible();
  await expect(search(page)).toBeFocused();

  await search(page).fill(name);

  await dialog(page).getByRole("button", {
    name: `${name} ${code}`,
    exact: true,
  }).click();

  await expect(dialog(page)).toBeHidden();

  await expect(trigger(page)).toHaveAccessibleName(
    `Phone country code: ${name} ${code}`,
  );
}

test("all 56 phone regions can be selected without runtime errors", async ({ page }) => {
  test.setTimeout(180_000);

  const errors: string[] = [];

  page.on("pageerror", error => {
    errors.push(error.message);
  });

  await openCheckout(page);

  const countries = getEuropeanPhoneCountries("en").all;

  expect(countries).toHaveLength(56);

  await trigger(page).click();

  await expect(dialog(page).getByRole("button"))
    .toHaveCount(56);

  await page.keyboard.press("Escape");

  await expect(dialog(page)).toBeHidden();

  for (const country of countries) {
    await selectCountry(
      page,
      country.name,
      country.callingCode,
    );

    console.log(
      `PASS: ${country.code} ${country.callingCode}`,
    );
  }

  expect(errors).toEqual([]);
});

test("phone country search by name and calling code", async ({ page }) => {
  await openCheckout(page);

  await trigger(page).click();

  await search(page).fill("Ukraine");

  await expect(dialog(page).getByRole("button", {
    name: "Ukraine +380",
    exact: true,
  })).toBeVisible();

  await search(page).fill("+380");

  await expect(dialog(page).getByRole("button"))
    .toHaveCount(1);

  await expect(dialog(page).getByRole("button", {
    name: "Ukraine +380",
    exact: true,
  })).toBeVisible();

  await page.keyboard.press("Escape");

  await expect(dialog(page)).toBeHidden();

  await trigger(page).click();

  await expect(search(page)).toHaveValue("");

  await expect(dialog(page).getByRole("button"))
    .toHaveCount(56);
});

test("excluded countries are absent from the phone directory", async ({ page }) => {
  await openCheckout(page);

  await trigger(page).click();

  for (const query of [
    "Russia",
    "Belarus",
    "+7",
    "+375",
  ]) {
    await search(page).fill(query);

    if (query === "+7") {
      // Kazakhstan shares +7 and remains allowed.
      await expect(dialog(page).getByRole("button", {
        name: /Russia/,
      })).toHaveCount(0);

      await expect(dialog(page).getByRole("button", {
        name: /Kazakhstan/,
      })).toBeVisible();

      continue;
    }

    await expect(dialog(page).getByRole("button"))
      .toHaveCount(0);

    await expect(dialog(page).getByText("No results", {
      exact: true,
    })).toBeVisible();
  }
});

test("changing country with a filled phone keeps the input usable", async ({ page }) => {
  const errors: string[] = [];

  page.on("pageerror", error => {
    errors.push(error.message);
  });

  await openCheckout(page);

  await phone(page).fill("0791234567");

  await expect(phone(page)).not.toHaveValue("");

  await selectCountry(page, "Italy", "+39");

  await expect(phone(page)).toBeFocused();

  await phone(page).fill("3123456789");

  await expect(phone(page)).not.toHaveValue("");

  await selectCountry(page, "Ukraine", "+380");

  await expect(phone(page)).toBeFocused();

  await phone(page).fill("501234567");

  await expect(phone(page)).not.toHaveValue("");

  await selectCountry(page, "Switzerland", "+41");

  await expect(phone(page)).toBeFocused();

  expect(errors).toEqual([]);
});

test("phone directory fits four languages and six viewport sizes", async ({ page }) => {
  test.setTimeout(180_000);

  const errors: string[] = [];

  page.on("pageerror", error => {
    errors.push(error.message);
  });

  await openCheckout(page);

  const locales = [
    { code: "de", label: "Telefonvorwahl" },
    { code: "fr", label: "Indicatif téléphonique" },
    { code: "it", label: "Prefisso telefonico" },
    { code: "en", label: "Phone country code" },
  ];

  const sizes = [
    { width: 320, height: 568 },
    { width: 360, height: 780 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
  ];

  for (const locale of locales) {
    await page.goto(`/s/demo/${locale.code}/checkout`);

    const button = page.getByRole("main").getByRole("button", {
      name: new RegExp(`^${locale.label}:`),
    });

    const panel = page.getByRole("dialog", {
      name: locale.label,
      exact: true,
    });

    await expect(button).toBeVisible();

    for (const size of sizes) {
      await page.setViewportSize(size);

      await button.click();

      await expect(panel).toBeVisible();

      await expect(panel.getByRole("button"))
        .toHaveCount(56);

      const box = await panel.boundingBox();

      expect(box).not.toBeNull();

      if (!box) throw new Error("Phone directory has no layout");

      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.y).toBeGreaterThanOrEqual(-1);

      expect(box.x + box.width)
        .toBeLessThanOrEqual(size.width + 1);

      expect(box.y + box.height)
        .toBeLessThanOrEqual(size.height + 1);

      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1,
      );

      expect(overflow).toBe(false);

      await page.keyboard.press("Escape");

      await expect(panel).toBeHidden();

      console.log(
        `PASS: ${locale.code} ${size.width}x${size.height}`,
      );
    }
  }

  expect(errors).toEqual([]);
});


test("international phone input detects country and preserves E.164", async ({ page }) => {
  await openCheckout(page);

  const errors: string[] = [];

  page.on("pageerror", (error) => {
    errors.push(error.message);
  });

  const cases = [
    {
      country: "Switzerland",
      code: "+41",
      input: "+41 79 123 45 67",
      normalized: "+41791234567",
    },
    {
      country: "Italy",
      code: "+39",
      input: "+39 312 345 6789",
      normalized: "+393123456789",
    },
    {
      country: "Germany",
      code: "+49",
      input: "+49 1512 3456789",
      normalized: "+4915123456789",
    },
    {
      country: "France",
      code: "+33",
      input: "+33 6 12 34 56 78",
      normalized: "+33612345678",
    },
    {
      country: "Ukraine",
      code: "+380",
      input: "+380 67 123 4567",
      normalized: "+380671234567",
    },
  ];

  for (const item of cases) {
    await phone(page).fill("");
    await selectCountry(page, "Switzerland", "+41");

    await phone(page).fill(item.input);
    await phone(page).press("Tab");

    await expect(trigger(page)).toHaveAccessibleName(
      `Phone country code: ${item.country} ${item.code}`,
    );

    await expect(phone(page)).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );

    await expect.poll(async () =>
      page.evaluate(() => {
        const key = Object.keys(sessionStorage).find(
          (key) => key.startsWith("checkout-draft:") && !key.endsWith(":attempt"),
        );

        if (!key) return null;

        const draft = JSON.parse(
          sessionStorage.getItem(key) ?? "{}",
        );

        return draft.phone ?? null;
      }),
    ).toBe(item.normalized);

    const displayed = await phone(page).inputValue();

    console.log(
      `PASS: ${item.country} | ${displayed} | ${item.normalized}`,
    );

    const prefix = trigger(page).locator("[data-phone-prefix]");

    await expect(prefix).toHaveCount(1);

    if (displayed.trim().startsWith("+")) {
      await expect(prefix).toBeHidden();

      expect(
        displayed.replace(/\D/g, ""),
        `${item.country}: international digits preserved`,
      ).toBe(item.normalized.slice(1));

      await expect(phone(page)).toHaveAttribute(
        "data-phone-format",
        "international",
      );
    } else {
      await expect(prefix).toBeVisible();
      await expect(prefix).toHaveText(item.code);

      await expect(phone(page)).toHaveAttribute(
        "data-phone-format",
        "national",
      );
    }

    console.log(
      `PASS: ${item.country} — no duplicate calling code`,
    );

    await phone(page).fill("");

    await expect(phone(page)).toHaveValue("");
    await expect(prefix).toBeVisible();

    await expect(phone(page)).toHaveAttribute(
      "data-phone-format",
      "national",
    );

    console.log(
      `PASS: ${item.country} — prefix restored after clearing`,
    );
  }

  expect(errors).toEqual([]);
});


test("unsupported phone numbers remain invalid", async ({ page }) => {
  await openCheckout(page);

  const unsupported = [
    "+79123456789",
    "+375291234567",
    "+12025550123",
    "+61412345678",
  ];

  for (const number of unsupported) {
    await phone(page).fill("");
    await phone(page).fill(number);
    await phone(page).press("Tab");

    await expect(phone(page)).toHaveAttribute(
      "aria-invalid",
      "true",
    );

    const displayed = await phone(page).inputValue();

    expect(displayed.replace(/\D/g, "")).toBe(
      number.slice(1),
    );

    console.log(`PASS: Unsupported number rejected: ${number}`);
  }

  await phone(page).fill("");
  await selectCountry(page, "Switzerland", "+41");
  await phone(page).fill("0791234567");
  await phone(page).press("Tab");

  await expect(phone(page)).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );

  await phone(page).fill("");
  await phone(page).press("Tab");

  await expect(phone(page)).toHaveValue("");

  await expect(phone(page)).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );

  console.log("PASS: Valid phone recovery");
  console.log("PASS: Empty optional phone accepted");
});

test("oversized phone is not silently truncated", async ({ page }) => {
  await openCheckout(page);

  const number = "+41791234567" + "9".repeat(35);

  await phone(page).fill("");
  await phone(page).focus();
  await page.keyboard.insertText(number);
  await phone(page).press("Tab");

  const displayed = await phone(page).inputValue();

  console.log(`Expected digits: ${number.slice(1).length}`);
  console.log(`Actual digits: ${displayed.replace(/\D/g, "").length}`);

  expect(
    displayed.replace(/\D/g, ""),
    "Phone digits must not be silently truncated",
  ).toBe(number.slice(1));

  await expect(phone(page)).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  await phone(page).fill("");
  await selectCountry(page, "Switzerland", "+41");
  await phone(page).fill("0791234567");
  await phone(page).press("Tab");

  await expect(phone(page)).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );

  console.log("PASS: Oversized phone rejected");
  console.log("PASS: Corrected phone accepted");
});


test("fallback phone preserves oversized input", async ({
  page,
  browser,
}) => {
  const base = "/s/demo/en";

  await page.goto(`${base}/p/windjacke-ridge`);

  await page.getByRole("main").getByRole("button", {
    name: "Add to cart",
    exact: true,
  }).click();

  await page.waitForURL(`${base}/cart`);

  const context = await browser.newContext({
    baseURL: "http://localhost:3000",
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
    viewport: {
      width: 1440,
      height: 900,
    },
  });

  try {
    const fallback = await context.newPage();

    await fallback.goto(`${base}/checkout`);

    const phone = fallback.locator(
      'main input[name="phone"][type="tel"]',
    );

    await expect(phone).toBeVisible();

    expect(
      await phone.getAttribute("maxlength"),
    ).toBeNull();

    const oversized = "+41" + "9".repeat(43);

    await phone.focus();
    await fallback.keyboard.insertText(oversized);

    await expect(phone).toHaveValue(oversized);

    await phone.fill("+41791234567");

    await expect(phone).toHaveValue("+41791234567");

    console.log("PASS: Fallback phone preserves complete input");
    console.log("PASS: Fallback phone accepts corrected input");
  } finally {
    await context.close();
  }
});
