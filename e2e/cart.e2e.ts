import { expect, test } from "@playwright/test";

const base = "/s/demo/en";

test.describe("Cart lifecycle", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("add, change quantity, reload and remove", async ({ page }) => {
    const errors: string[] = [];

    page.on("pageerror", (error) => {
      errors.push(error.message);
    });

    const main = page.getByRole("main");
    const empty = main.getByText("Your cart is empty.", { exact: true });
    const quantity = main.getByRole("textbox", { name: "Quantity", exact: true });
    const saving = main.getByText("Saving changes…", { exact: true });
    const saveError = main.getByText("Changes could not be saved.", { exact: true });

    const expectCount = async (count: number) => {
      await expect(
        page.getByRole("banner").getByRole("link", {
          name: new RegExp(`^Cart, ${count} items?$`),
        }),
      ).toBeVisible();
    };

    const expectSaved = async () => {
      await expect(saving.filter({ visible: true })).toHaveCount(0);
      await expect(saveError).toHaveCount(0);
    };

    await page.goto(`${base}/cart`);
    await expect(empty).toBeVisible();
    await expectCount(0);

    await page.goto(`${base}/p/windjacke-ridge`);

    const add = main.getByRole("button", {
      name: "Add to cart",
      exact: true,
    });

    await expect(add).toBeEnabled();
    await add.click();
    await page.waitForURL(`${base}/cart`);

    await expect(quantity).toBeVisible();
    await expect(quantity).toHaveValue("1");
    await expectCount(1);

    const increase = main.getByRole("button", {
      name: "Increase quantity",
      exact: true,
    });

    const decrease = main.getByRole("button", {
      name: "Decrease quantity",
      exact: true,
    });

    await expect(increase).toBeEnabled();
    await increase.click();

    await expect(quantity).toHaveValue("2");
    await expectCount(2);
    await expectSaved();

    await page.reload();
    await expect(quantity).toHaveValue("2");
    await expectCount(2);

    await decrease.click();

    await expect(quantity).toHaveValue("1");
    await expectCount(1);
    await expectSaved();

    await page.reload();
    await expect(quantity).toHaveValue("1");
    await expectCount(1);

    await main.getByRole("button", {
      name: "Remove",
      exact: true,
    }).click();

    await expect(quantity).toHaveCount(0);
    await expectSaved();
    await expect(empty).toBeVisible();
    await expectCount(0);

    await page.reload();
    await expect(empty).toBeVisible();
    await expectCount(0);

    expect(errors).toEqual([]);
  });
});


test("rapid quantity changes survive navigation", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.goto(`${base}/p/windjacke-ridge`);

  const main = page.getByRole("main");

  await main.getByRole("button", {
    name: "Add to cart",
    exact: true,
  }).click();

  await page.waitForURL(`${base}/cart`);

  const quantity = main.getByRole("textbox", {
    name: "Quantity",
    exact: true,
  });

  const increase = main.getByRole("button", {
    name: "Increase quantity",
    exact: true,
  });

  const decrease = main.getByRole("button", {
    name: "Decrease quantity",
    exact: true,
  });

  await expect(quantity).toHaveValue("1");

  await increase.click();
  await decrease.click();
  await increase.click();

  await expect(quantity).toHaveValue("2");

  const continueShopping = main.getByRole("link", {
    name: "Continue shopping",
    exact: true,
  });

  await continueShopping.click();

  const cartLink = page.getByRole("banner").getByRole("link", {
    name: /^Cart, 2 items?$/,
  });

  await expect(cartLink).toBeVisible();

  if (new URL(page.url()).pathname.endsWith("/cart")) {
    await expect(
      main.getByText("Saving changes…", { exact: true }).filter({ visible: true }),
    ).toHaveCount(0);

    await expect(
      main.getByRole("link", {
        name: "Checkout",
        exact: true,
      }),
    ).toBeVisible();

    await expect(async () => {
      if (new URL(page.url()).pathname.endsWith("/cart")) {
        await continueShopping.click();
      }

      await expect(page).toHaveURL(base, { timeout: 1000 });
    }).toPass({ timeout: 5000 });
  }

  await page.waitForURL(base);

  await cartLink.click();
  await page.waitForURL(`${base}/cart`);

  await expect(quantity).toHaveValue("2");

  await page.reload();
  await expect(quantity).toHaveValue("2");

  await expect(
    main.getByRole("listitem").getByText("CHF 259.80", {
      exact: true,
    }),
  ).toBeVisible();

  await expect(
    main.getByRole("complementary").getByText("Free", {
      exact: true,
    }),
  ).toBeVisible();
});


test("cart responsive layout in four languages", async ({ page }) => {
  test.setTimeout(180_000);

  const viewports = [
    { width: 320, height: 568 },
    { width: 360, height: 780 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 767, height: 900 },
    { width: 768, height: 1024 },
    { width: 1023, height: 768 },
    { width: 1024, height: 768 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
  ];

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/p/windjacke-ridge`);

  await page.getByRole("main").getByRole("button", {
    name: "Add to cart",
    exact: true,
  }).click();

  await page.waitForURL(`${base}/cart`);

  const errors: string[] = [];

  page.on("pageerror", (error) => {
    errors.push(error.message);
  });

  for (const locale of ["de", "fr", "it", "en"]) {
    await page.goto(`/s/demo/${locale}/cart`);

    const main = page.getByRole("main");
    const item = main.getByRole("listitem");
    const quantity = item.locator('input[inputmode="numeric"]');
    const summary = main.getByRole("complementary");

    await expect(item).toHaveCount(1);
    await expect(quantity).toHaveValue("1");

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);

      await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(item.getByRole("img")).toBeVisible();
      await expect(quantity).toBeVisible();
      await expect(summary).toBeVisible();

      const layout = await page.evaluate(() => {
        const root = document.documentElement;
        const main = document.querySelector("main");

        return {
          viewport: root.clientWidth,
          document: root.scrollWidth,
          mainWidth: main?.clientWidth ?? 0,
          mainScroll: main?.scrollWidth ?? 0,
        };
      });

      const label = `${locale.toUpperCase()} ${viewport.width}x${viewport.height}`;

      expect(layout.document, label).toBeLessThanOrEqual(
        layout.viewport + 1,
      );

      expect(layout.mainScroll, label).toBeLessThanOrEqual(
        layout.mainWidth + 1,
      );

      const quantityBox = await quantity.boundingBox();
      const summaryBox = await summary.boundingBox();

      expect(quantityBox, label).not.toBeNull();
      expect(summaryBox, label).not.toBeNull();

      if (quantityBox && summaryBox) {
        expect(quantityBox.x, label).toBeGreaterThanOrEqual(0);
        expect(
          quantityBox.x + quantityBox.width,
          label,
        ).toBeLessThanOrEqual(viewport.width + 1);

        expect(summaryBox.x, label).toBeGreaterThanOrEqual(0);
        expect(
          summaryBox.x + summaryBox.width,
          label,
        ).toBeLessThanOrEqual(viewport.width + 1);
      }

      console.log(`PASS: ${label}`);
    }
  }

  expect(errors).toEqual([]);
});


test("cart geometry stays stable during quantity updates", async ({ page }) => {
  test.setTimeout(120_000);
  const base = "/s/demo/en";

  await page.goto(`${base}/p/windjacke-ridge`);
  await page.getByRole("main").getByRole("button", {
    name: "Add to cart",
    exact: true,
  }).click();

  await page.waitForURL(`**${base}/cart`);

  const sizes = [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
    { width: 1440, height: 900 },
  ];

  const geometry = () => page.evaluate(() => {
    const selectors = [
      "header",
      "main h1",
      "main ul",
      "main li",
      "main .stepper",
      "main aside",
      "footer",
    ];

    return selectors.flatMap(selector =>
      [...document.querySelectorAll(selector)].map(el => {
        const r = el.getBoundingClientRect();
        return {
          selector,
          x: Math.round(r.x + window.scrollX),
          y: Math.round(r.y + window.scrollY),
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
      })
    );
  });

  for (const size of sizes) {
    await page.setViewportSize(size);

    for (const locale of ["de", "fr", "it", "en"]) {
      await page.goto(`/s/demo/${locale}/cart`);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => document.fonts.ready);

      const stepper = page.locator("main .stepper").first();
      const quantity = stepper.locator("input");
      const buttons = stepper.locator("button");

      await buttons.last().scrollIntoViewIfNeeded();

      const before = await geometry();

      await buttons.last().click();
      await expect(quantity).toHaveValue("2");

      expect(
        await geometry(),
        `${size.width}px ${locale}: increase`
      ).toEqual(before);

      await expect(
        page.locator("main aside a")
      ).toBeVisible();

      expect(
        await geometry(),
        `${size.width}px ${locale}: saved`
      ).toEqual(before);

      await buttons.first().click();
      await expect(quantity).toHaveValue("1");

      expect(
        await geometry(),
        `${size.width}px ${locale}: decrease`
      ).toEqual(before);

      await expect(
        page.locator("main aside a")
      ).toBeVisible();

      expect(
        await geometry(),
        `${size.width}px ${locale}: restored`
      ).toEqual(before);

      console.log(`PASS: Stable cart ${size.width}px ${locale}`);
    }
  }
});
