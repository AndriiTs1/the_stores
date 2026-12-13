import {
  test,
  expect,
  type Page,
} from "@playwright/test";

import { getDict } from "../src/lib/i18n";
import { getDeliveryMarket } from "../src/lib/delivery-market";
import { errorText } from "../src/lib/validation";

const base = "/s/demo/en";

const countryTrigger = (page: Page) =>
  page.locator('main button[id$="-country"]');

const countryPanel = (page: Page) =>
  page.getByRole("dialog");

const countryValue = (page: Page) =>
  page.locator('main input[name="country"]');

const phone = (page: Page) =>
  page.locator('main input[name="phone"][type="tel"]');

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

  await expect(countryTrigger(page)).toBeVisible();
  await expect(phone(page)).toBeVisible();
}

test("delivery coverage contains 2 enabled and 54 disabled regions", async ({ page }) => {
  await openCheckout(page);

  await countryTrigger(page).click();

  const panel = countryPanel(page);

  await expect(panel).toBeVisible();

  await expect(panel.getByRole("button"))
    .toHaveCount(56);

  await expect(panel.locator("button:enabled"))
    .toHaveCount(2);

  await expect(panel.locator("button:disabled"))
    .toHaveCount(54);

  const market = getDeliveryMarket("en");

  for (const country of market.all) {
    const row = panel.getByRole("button", {
      name: country.available
        ? country.name
        : `${country.name} Unavailable`,
      exact: true,
    });

    await expect(row).toHaveCount(1);

    if (country.available) {
      await expect(row).toBeEnabled();
    } else {
      await expect(row).toBeDisabled();
    }
  }

  await expect(panel.getByText(
    "2 / 56 available",
    { exact: true },
  )).toBeVisible();

  await expect(countryValue(page)).toHaveValue("CH");
});

test("Switzerland and Liechtenstein can be selected", async ({ page }) => {
  await openCheckout(page);

  for (const [code, name] of [
    ["LI", "Liechtenstein"],
    ["CH", "Switzerland"],
  ]) {
    await countryTrigger(page).click();

    const panel = countryPanel(page);

    await expect(panel.getByRole("searchbox"))
      .toBeFocused();

    await panel.getByRole("button", {
      name,
      exact: true,
    }).click();

    await expect(panel).toBeHidden();
    await expect(countryValue(page)).toHaveValue(code);

    await expect(countryTrigger(page))
      .toHaveAccessibleName(new RegExp(`${name}$`));
  }
});

test("delivery search preserves availability and excludes unsupported regions", async ({ page }) => {
  await openCheckout(page);

  await countryTrigger(page).click();

  const panel = countryPanel(page);
  const search = panel.getByRole("searchbox");

  await search.fill("Ukraine");

  await expect(panel.getByRole("button", {
    name: "Ukraine Unavailable",
    exact: true,
  })).toBeDisabled();

  await expect(countryValue(page)).toHaveValue("CH");

  for (const query of ["Russia", "Belarus", "zzzzzz"]) {
    await search.fill(query);

    await expect(panel.getByRole("button"))
      .toHaveCount(0);

    await expect(panel.getByRole("status"))
      .toHaveText("No countries found");
  }

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  await countryTrigger(page).click();

  await expect(search).toHaveValue("");
  await expect(panel.getByRole("button")).toHaveCount(56);
});

test("invalid phone shows an error and valid phone clears it", async ({ page }) => {
  await openCheckout(page);

  const field = phone(page);

  await field.fill("123");
  await field.press("Tab");

  const message = page.getByRole("main").getByText(
    errorText("phone", "en"),
    { exact: true },
  );

  await expect(message).toBeVisible();

  await field.fill("0791234567");
  await field.press("Tab");

  await expect(message).toBeHidden();

  await field.fill("");
  await field.press("Tab");

  await expect(message).toBeHidden();
});

test("delivery directory fits four languages and seven viewport sizes", async ({ page }) => {
  test.setTimeout(180_000);

  const errors: string[] = [];

  page.on("pageerror", error => {
    errors.push(error.message);
  });

  await openCheckout(page);

  const sizes = [
    { width: 320, height: 568 },
    { width: 360, height: 780 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ];

  for (const locale of ["de", "fr", "it", "en"]) {
    const d = getDict(locale);

    await page.goto(`/s/demo/${locale}/checkout`);

    await expect(countryTrigger(page)).toBeVisible();

    for (const size of sizes) {
      await page.setViewportSize(size);

      await countryTrigger(page).click();

      const panel = countryPanel(page);

      await expect(panel).toBeVisible();

      await expect(panel.getByRole("searchbox"))
        .toHaveAccessibleName(d.countrySearch);

      await expect(panel.getByRole("button"))
        .toHaveCount(56);

      await expect(panel.locator("button:enabled"))
        .toHaveCount(2);

      await expect(panel.locator("button:disabled"))
        .toHaveCount(54);

      await expect(panel.getByText(
        d.countryCoverage
          .replace("{available}", "2")
          .replace("{total}", "56"),
        { exact: true },
      )).toBeVisible();

      const box = await panel.boundingBox();

      expect(box).not.toBeNull();

      if (!box) {
        throw new Error("Delivery directory has no layout");
      }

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
        `PASS: ${locale} ${size.width}x${size.height}`,
      );
    }
  }

  expect(errors).toEqual([]);
});


test("draft survives client navigation after reload", async ({ page }) => {
  await openCheckout(page);

  const name = page.locator('main input[name="name"]');
  const email = page.locator('main input[name="email"]');

  await name.fill("Before Reload");
  await email.fill("before@example.com");

  await page.reload();

  await expect(name).toHaveValue("");
  await expect(email).toHaveValue("");

  await name.fill("Test Customer");
  await email.fill("customer@example.com");

  await expect.poll(() =>
    page.evaluate(() =>
      Object.keys(sessionStorage)
        .filter((key) => key.startsWith("checkout-draft:") && !key.endsWith(":attempt"))
        .some((key) => {
          const raw = sessionStorage.getItem(key);
          if (!raw) return false;

          const draft = JSON.parse(raw);

          return draft.name === "Test Customer" &&
            draft.email === "customer@example.com";
        }),
    ),
  ).toBe(true);

  await page.evaluate(() => {
    document.documentElement.dataset.draftTest = "same-document";
  });

  const cartLink = page.locator(
    'header a[href$="/cart"]:visible',
  ).first();

  await expect(cartLink).toBeVisible();

  await cartLink.click();

  await page.waitForURL(`${base}/cart`);

  await expect(page.locator("html")).toHaveAttribute(
    "data-draft-test",
    "same-document",
  );

  const checkoutLink = page.locator(
    'main a[href$="/checkout"]:visible',
  ).first();

  await expect(checkoutLink).toBeVisible();

  await checkoutLink.click();

  await page.waitForURL(`${base}/checkout`);

  await expect(page.locator("html")).toHaveAttribute(
    "data-draft-test",
    "same-document",
  );

  await expect(name).toHaveValue("Test Customer");
  await expect(email).toHaveValue("customer@example.com");

  console.log("PASS: Draft survives client navigation after reload");
});


const draftFields = {
  name: "Test Customer",
  email: "customer@example.com",
  street: "Via Test 10",
  zip: "6900",
  city: "Lugano",
  addressDetails: "Apartment 4",
};

async function fillDraftFields(page: Page) {
  for (const [name, value] of Object.entries(draftFields)) {
    await page.locator(`main input[name="${name}"]`).fill(value);
  }

  await expect.poll(() =>
    page.evaluate((expected) =>
      Object.keys(sessionStorage)
        .filter((key) => key.startsWith("checkout-draft:") && !key.endsWith(":attempt"))
        .some((key) => {
          const raw = sessionStorage.getItem(key);
          if (!raw) return false;

          const draft = JSON.parse(raw);

          return Object.entries(expected).every(
            ([name, value]) => draft[name] === value,
          );
        }),
      draftFields,
    ),
  ).toBe(true);
}

async function expectDraftFields(page: Page, empty = false) {
  for (const [name, value] of Object.entries(draftFields)) {
    await expect(
      page.locator(`main input[name="${name}"]`),
    ).toHaveValue(empty ? "" : value);
  }
}

test("draft clears on every checkout reload", async ({ page }) => {
  await openCheckout(page);

  for (let cycle = 0; cycle < 2; cycle++) {
    await fillDraftFields(page);

    await page.reload();

    await expectDraftFields(page, true);

    await expect(countryValue(page)).toHaveValue("CH");
  }

  console.log("PASS: Two independent checkout reloads");
});

test("draft survives cart reload", async ({ page }) => {
  await openCheckout(page);

  await fillDraftFields(page);

  await page.locator(
    'header a[href$="/cart"]:visible',
  ).first().click();

  await page.waitForURL(`${base}/cart`);

  await page.reload();

  await page.locator(
    'main a[href$="/checkout"]:visible',
  ).first().click();

  await page.waitForURL(`${base}/checkout`);

  await expectDraftFields(page);

  console.log("PASS: Cart reload preserves checkout draft");
});

test("draft survives language navigation", async ({ page }) => {
  await openCheckout(page);

  await page.reload();

  await fillDraftFields(page);

  for (const locale of ["de", "fr", "it", "en"]) {
    await page.goto(`/s/demo/${locale}/checkout`);

    await expectDraftFields(page);

    await expect(countryValue(page)).toHaveValue("CH");

    console.log(`PASS: Draft preserved in ${locale}`);
  }
});


test("complete checkout draft survives navigation", async ({ page }) => {
  await openCheckout(page);

  await page.reload();

  await fillDraftFields(page);

  const salutation = page.locator(
    'main input[name="salutation"]',
  );

  const salutationButton = page.getByRole("button", {
    name: "Ms.",
    exact: true,
  });

  await salutationButton.click();

  await expect(salutation).toHaveValue("ms");

  await phone(page).fill("0791234567");
  await phone(page).press("Tab");

  await countryTrigger(page).click();

  await countryPanel(page).getByRole("button", {
    name: "Liechtenstein",
    exact: true,
  }).click();

  await expect(countryValue(page)).toHaveValue("LI");

  const phoneBefore = await phone(page).inputValue();

  expect(phoneBefore.length).toBeGreaterThan(0);

  await expect.poll(() =>
    page.evaluate(() =>
      Object.keys(sessionStorage)
        .filter((key) => key.startsWith("checkout-draft:") && !key.endsWith(":attempt"))
        .some((key) => {
          const raw = sessionStorage.getItem(key);
          if (!raw) return false;

          const draft = JSON.parse(raw);

          return draft.salutation === "ms" &&
            draft.country === "LI" &&
            draft.phone === "+41791234567";
        }),
    ),
  ).toBe(true);

  await page.evaluate(() => {
    document.documentElement.dataset.completeDraftTest = "same-document";
  });

  await page.locator(
    'header a[href$="/cart"]:visible',
  ).first().click();

  await page.waitForURL(`${base}/cart`);

  await page.locator(
    'main a[href$="/checkout"]:visible',
  ).first().click();

  await page.waitForURL(`${base}/checkout`);

  await expect(page.locator("html")).toHaveAttribute(
    "data-complete-draft-test",
    "same-document",
  );

  await expectDraftFields(page);

  await expect(salutation).toHaveValue("ms");
  await expect(salutationButton).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await expect(countryValue(page)).toHaveValue("LI");
  await expect(phone(page)).toHaveValue(phoneBefore);

  console.log("PASS: All nine checkout fields preserved");

  await page.reload();

  await expectDraftFields(page, true);
  await expect(salutation).toHaveValue("");
  await expect(countryValue(page)).toHaveValue("CH");
  await expect(phone(page)).toHaveValue("");

  await expect(salutationButton).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  console.log("PASS: All checkout fields reset to defaults");
});


test("international phone drafts preserve formatting", async ({ page }) => {
  test.setTimeout(120_000);

  await openCheckout(page);

  const errors: string[] = [];

  page.on("pageerror", error => {
    errors.push(error.message);
  });

  const cases = [
    {
      country: "Switzerland",
      national: "0791234567",
      normalized: "+41791234567",
    },
    {
      country: "Italy",
      national: "3123456789",
      normalized: "+393123456789",
    },
    {
      country: "Germany",
      national: "015123456789",
      normalized: "+4915123456789",
    },
    {
      country: "France",
      national: "0612345678",
      normalized: "+33612345678",
    },
    {
      country: "Ukraine",
      national: "0671234567",
      normalized: "+380671234567",
    },
  ];

  const trigger = page.getByRole("button", {
    name: /^Phone country code:/,
  });

  for (const item of cases) {
    await phone(page).fill("");

    await trigger.click();

    const panel = page.getByRole("dialog");

    await expect(panel).toBeVisible();

    await panel.getByRole("button", {
      name: new RegExp(`^${item.country} `),
    }).click();

    await expect(panel).toBeHidden();

    await phone(page).fill(item.national);
    await phone(page).press("Tab");

    await expect(
      page.getByRole("main").getByText(
        errorText("phone", "en"),
        { exact: true },
      ),
    ).toBeHidden();

    const before = await phone(page).inputValue();

    expect(before.length).toBeGreaterThan(0);
    expect(before.startsWith("+")).toBe(false);

    await expect.poll(() =>
      page.evaluate((normalized) =>
        Object.keys(sessionStorage)
          .filter(key => key.startsWith("checkout-draft:") && !key.endsWith(":attempt"))
          .some(key => {
            const raw = sessionStorage.getItem(key);
            if (!raw) return false;

            return JSON.parse(raw).phone === normalized;
          }),
        item.normalized,
      ),
    ).toBe(true);

    await page.locator(
      'header a[href$="/cart"]:visible',
    ).first().click();

    await page.waitForURL(`${base}/cart`);

    await page.locator(
      'main a[href$="/checkout"]:visible',
    ).first().click();

    await page.waitForURL(`${base}/checkout`);

    await expect(phone(page)).toHaveValue(before);

    await expect(trigger).toHaveAccessibleName(
      new RegExp(item.country),
    );

    console.log(
      `PASS: ${item.country} — national format and country preserved`,
    );
  }

  expect(errors).toEqual([]);
});




test("checkout focuses first invalid field without submitting", async ({ page }) => {
  await openCheckout(page);

  await expect(
    page.getByRole("button", {
      name: /^Phone country code:/,
    }),
  ).toBeVisible();

  const name = page.locator('main input[name="name"]');
  const email = page.locator('main input[name="email"]');
  const zip = page.locator('main input[name="zip"]');
  const city = page.locator('main input[name="city"]');
  const street = page.locator('main input[name="street"]');

  await name.fill("");
  await email.fill("");
  await zip.fill("");
  await city.fill("");
  await street.fill("");

  const urlBefore = page.url();

  // Block all POST requests after opening checkout.
  // This test must never create an order or payment.
  const postRequests: string[] = [];

  await page.route("**/*", async (route) => {
    if (route.request().method() === "POST") {
      postRequests.push(route.request().url());
      await route.abort();
      return;
    }

    await route.continue();
  });

  // requestSubmit exercises the real form validation even
  // when the storefront has ordering disabled.
  await name.evaluate((input) => {
    (input as HTMLInputElement).form?.requestSubmit();
  });

  await expect(name).toBeFocused();

  for (const field of [name, email, zip, city, street]) {
    await expect(field).toHaveAttribute("aria-invalid", "true");

    const errorId = await field.getAttribute("aria-describedby");
    expect(errorId).toBeTruthy();

    await expect(
      page.locator(`[id="${errorId}"]`),
    ).toBeVisible();
  }

  await name.fill("Test Customer");
  await name.press("Tab");

  await name.evaluate((input) => {
    (input as HTMLInputElement).form?.requestSubmit();
  });

  await expect(email).toBeFocused();
  await expect(page).toHaveURL(urlBefore);

  expect(postRequests).toEqual([]);
});

test("checkout draft survives browser back and forward", async ({ page }) => {
  await openCheckout(page);
  await fillDraftFields(page);

  await page.goto(`${base}/cart`);

  await page.goBack();
  await expect(page).toHaveURL(`${base}/checkout`);
  await expectDraftFields(page);

  await page.goForward();
  await expect(page).toHaveURL(`${base}/cart`);

  await page.goBack();
  await expect(page).toHaveURL(`${base}/checkout`);
  await expectDraftFields(page);
});

test("checkout drafts remain independent in separate tabs", async ({ page }) => {
  await openCheckout(page);
  await fillDraftFields(page);

  const second = await page.context().newPage();

  try {
    await second.goto(`${base}/checkout`);

    await expect(
      second.getByRole("button", {
        name: /^Phone country code:/,
      }),
    ).toBeVisible();

    const name = second.locator('main input[name="name"]');

    await expect(name).toHaveValue("");
    await name.fill("Second Customer");

    await expect.poll(() =>
      second.evaluate(() =>
        Object.keys(sessionStorage)
          .filter(key => key.startsWith("checkout-draft:") && !key.endsWith(":attempt"))
          .some(key => {
            const raw = sessionStorage.getItem(key);
            return raw &&
              JSON.parse(raw).name === "Second Customer";
          }),
      ),
    ).toBe(true);

    await expectDraftFields(page);

    await second.reload();
    await expect(name).toHaveValue("");

    await expectDraftFields(page);
  } finally {
    await second.close();
  }
});

test("complete draft survives header language switching", async ({ page }) => {
  await openCheckout(page);
  await fillDraftFields(page);

  const expected = {
    ...draftFields,
    salutation: "ms",
    phone: "+41791234567",
    country: "LI",
  };

  await page.getByRole("main").getByRole("button", {
    name: "Ms.",
    exact: true,
  }).click();

  await countryTrigger(page).click();

  await countryPanel(page).getByRole("button", {
    name: "Liechtenstein",
    exact: true,
  }).click();

  await expect(
    page.getByRole("button", {
      name: /^Phone country code:/,
    }),
  ).toHaveAccessibleName(/Switzerland/);

  await phone(page).fill("0791234567");
  await phone(page).press("Tab");

  const phoneBefore = await phone(page).inputValue();

  expect(phoneBefore.length).toBeGreaterThan(0);
  expect(phoneBefore.startsWith("+")).toBe(false);

  const expectCompleteDraft = async () => {
    await expect.poll(() =>
      page.evaluate((values) =>
        Object.keys(sessionStorage)
          .filter((key) =>
            key.startsWith("checkout-draft:") && !key.endsWith(":attempt")
          )
          .some((key) => {
            const raw = sessionStorage.getItem(key);
            if (!raw) return false;

            const draft = JSON.parse(raw);

            return Object.entries(values).every(
              ([name, value]) => draft[name] === value,
            );
          }),
        expected,
      ),
    ).toBe(true);

    for (const [key, value] of Object.entries(expected)) {
      if (key === "phone") continue;

      await expect(
        page.locator(`main input[name="${key}"]`),
      ).toHaveValue(value);
    }

    await expect(phone(page)).toHaveValue(phoneBefore);
  };

  await expectCompleteDraft();

  const documentRequests: string[] = [];

  page.on("request", (request) => {
    if (
      request.resourceType() === "document" &&
      request.isNavigationRequest() &&
      request.frame() === page.mainFrame()
    ) {
      documentRequests.push(
        new URL(request.url()).pathname,
      );
    }
  });

  const contextBefore = await page.evaluate(
    () => performance.timeOrigin,
  );

  for (const locale of ["de", "fr", "it", "en"]) {
    const language = page.locator(
      `header a[hreflang="${locale}"]:visible`,
    );

    await expect(language).toHaveCount(1);

    await expect(language).toHaveAttribute(
      "href",
      `/s/demo/${locale}/checkout`,
    );

    await language.click();

    await expect(page).toHaveURL(
      new RegExp(`/s/demo/${locale}/checkout$`),
    );

    await expect(language).toHaveAttribute(
      "aria-current",
      "true",
    );

    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      locale,
    );

    await expectCompleteDraft();

    const contextAfter = await page.evaluate(
      () => performance.timeOrigin,
    );

    expect(
      contextAfter,
      `JavaScript context preserved in ${locale}`,
    ).toBe(contextBefore);

    expect(
      documentRequests,
      `No document navigation in ${locale}`,
    ).toEqual([]);

    console.log(
      `PASS: Complete draft preserved through Header (${locale})`,
    );
  }
});

for (const restoreDraft of [false, true]) {
  test(
    `early checkout input survives hydration (${restoreDraft ? "existing draft" : "reload"})`,
    async ({ page }) => {
      await openCheckout(page);
      await fillDraftFields(page);

      let releaseScripts!: () => void;

      const scriptGate = new Promise<void>((resolve) => {
        releaseScripts = resolve;
      });

      let blockedScripts = 0;

      await page.route("**/*", async (route) => {
        if (route.request().resourceType() === "script") {
          blockedScripts++;
          await scriptGate;
        }

        await route.continue();
      });

      const earlyName = "Early Customer";
      const earlyEmail = "early@example.com";
      const earlyPhone = "+41791234567";

      const name = page.locator('main input[name="name"]');
      const email = page.locator('main input[name="email"]');

      try {
        if (restoreDraft) {
          await page.goto("/s/demo/de/checkout", {
            waitUntil: "commit",
          });
        } else {
          await page.reload({
            waitUntil: "commit",
          });
        }

        await expect(name).toBeVisible();
        await expect(email).toBeVisible();
        await expect(phone(page)).toBeVisible();

        await expect.poll(() => blockedScripts)
          .toBeGreaterThan(0);

        // The server-rendered phone must still be a native input.
        await expect(phone(page)).toHaveAttribute("name", "phone");

        await name.fill(earlyName);
        await email.fill(earlyEmail);
        await phone(page).fill(earlyPhone);

        await expect(name).toHaveValue(earlyName);
        await expect(email).toHaveValue(earlyEmail);
        await expect(phone(page)).toHaveValue(earlyPhone);

        console.log("PASS: Input entered before hydration");
      } finally {
        releaseScripts();
      }

      await page.waitForLoadState("load");

      const expected = {
        name: earlyName,
        email: earlyEmail,
        phone: earlyPhone,
        country: "CH",
        street: restoreDraft ? draftFields.street : "",
        zip: restoreDraft ? draftFields.zip : "",
        city: restoreDraft ? draftFields.city : "",
        addressDetails: restoreDraft
          ? draftFields.addressDetails
          : "",
        salutation: "",
      };

      await expect.poll(() =>
        page.evaluate((values) =>
          Object.keys(sessionStorage)
            .filter((key) =>
              key.startsWith("checkout-draft:") && !key.endsWith(":attempt")
            )
            .some((key) => {
              const raw = sessionStorage.getItem(key);
              if (!raw) return false;

              const draft = JSON.parse(raw);

              return Object.entries(values).every(
                ([name, value]) => draft[name] === value,
              );
            }),
          expected,
        ),
      ).toBe(true);

      for (const [key, value] of Object.entries(expected)) {
        if (key === "phone") continue;

        await expect(
          page.locator(`main input[name="${key}"]`),
        ).toHaveValue(value);
      }

      await expect.poll(async () =>
        (await phone(page).inputValue()).replace(/\D/g, "")
      ).toMatch(/^(41791234567|0791234567|791234567)$/);

      console.log(
        "PASS: Early input and draft preserved after hydration",
      );
    },
  );
}
