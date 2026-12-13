import {
  test,
  expect,
  type Page,
} from "@playwright/test";

import { getDict } from "../src/lib/i18n";

const base = "/s/demo/en";

const mobileSummary = (page: Page) =>
  page.locator("main details").filter({
    has: page.locator("summary"),
  }).filter({
    has: page.locator("dl"),
  });

const desktopSummary = (page: Page) =>
  page.locator("main aside").filter({
    has: page.locator("dl"),
  });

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

  await expect(desktopSummary(page)).toBeVisible();
}

test("desktop keeps products collapsed and totals visible", async ({ page }) => {
  await openCheckout(page);

  const panel = desktopSummary(page);
  const details = panel.locator("details");
  const trigger = details.locator("summary");

  await expect(details).not.toHaveAttribute("open", "");
  await expect(details.locator("ul")).toBeHidden();
  await expect(panel.locator("dl")).toBeVisible();

  const before = await panel.locator("dl").innerText();

  await trigger.click();

  await expect(details).toHaveAttribute("open", "");
  await expect(details.locator("ul")).toBeVisible();
  await expect(details.locator("li")).toHaveCount(1);
  await expect(panel.locator("dl")).toHaveText(before, {
    useInnerText: true,
  });

  await trigger.click();

  await expect(details.locator("ul")).toBeHidden();
  await expect(panel.locator("dl")).toBeVisible();
});

test("keyboard can expand and collapse the desktop cart", async ({ page }) => {
  await openCheckout(page);

  const details = desktopSummary(page).locator("details");
  const trigger = details.locator("summary");

  await trigger.focus();
  await expect(trigger).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(details).toHaveAttribute("open", "");

  await page.keyboard.press("Space");
  await expect(details).not.toHaveAttribute("open", "");
  await expect(trigger).toBeFocused();
});

test("mobile uses a single expandable order summary", async ({ page }) => {
  await openCheckout(page);

  await page.setViewportSize({
    width: 390,
    height: 844,
  });

  const panel = mobileSummary(page);
  const trigger = panel.locator("summary");

  await expect(panel).toBeVisible();
  await expect(desktopSummary(page)).toBeHidden();

  await expect(panel.locator("dl")).toBeHidden();
  await expect(panel.locator("ul")).toBeHidden();

  await trigger.click();

  await expect(panel.locator("dl")).toBeVisible();
  await expect(panel.locator("ul")).toBeVisible();
  await expect(panel.locator("details")).toHaveCount(0);

  await trigger.click();

  await expect(panel.locator("dl")).toBeHidden();
  await expect(panel.locator("ul")).toBeHidden();
});

test("summary fits four languages and nine viewport sizes", async ({ page }) => {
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
    { width: 1023, height: 844 },
    { width: 1024, height: 844 },
    { width: 1279, height: 800 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
  ];

  for (const locale of ["de", "fr", "it", "en"]) {
    const d = getDict(locale);

    await page.goto(`/s/demo/${locale}/checkout`);

    for (const size of sizes) {
      await page.setViewportSize(size);

      const desktop = size.width >= 1280;

      const panel = desktop
        ? desktopSummary(page)
        : mobileSummary(page);

      const details = desktop
        ? panel.locator("details")
        : panel;

      const trigger = details.locator("summary");

      await expect(panel).toBeVisible();

      await expect(
        desktop ? mobileSummary(page) : desktopSummary(page),
      ).toBeHidden();

      await expect(details).not.toHaveAttribute("open", "");

      await trigger.click();

      await expect(details).toHaveAttribute("open", "");
      await expect(panel.locator("ul")).toBeVisible();

      for (const label of [
        d.subtotal,
        d.shipping,
        d.total,
      ]) {
        await expect(
          panel.locator("dt").getByText(label, {
            exact: true,
          }),
        ).toBeVisible();
      }

      const box = await panel.boundingBox();

      expect(box).not.toBeNull();

      if (!box) {
        throw new Error("Summary has no layout");
      }

      expect(box.x).toBeGreaterThanOrEqual(-1);

      expect(box.x + box.width)
        .toBeLessThanOrEqual(size.width + 1);

      const overflow = await page.evaluate(() =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth + 1,
      );

      expect(overflow).toBe(false);

      await trigger.click();

      await expect(details).not.toHaveAttribute("open", "");

      console.log(
        `PASS: ${locale} ${size.width}x${size.height}`,
      );
    }
  }

  expect(errors).toEqual([]);
});


test("cart and checkout financial totals match", async ({ page }) => {
  await openCheckout(page);

  for (const count of [1, 2]) {
    await page.goto(`${base}/cart`);

    const main = page.getByRole("main");

    const quantity = main.getByRole("textbox", {
      name: "Quantity",
      exact: true,
    });

    if (count === 2) {
      await main.getByRole("button", {
        name: "Increase quantity",
        exact: true,
      }).click();
    }

    await expect(quantity).toHaveValue(String(count));

    await expect(
      main.getByText("Saving changes…", {
        exact: true,
      }).filter({ visible: true }),
    ).toHaveCount(0);

    await expect(
      main.getByText("Changes could not be saved.", {
        exact: true,
      }),
    ).toHaveCount(0);

    await page.reload();

    await expect(quantity).toHaveValue(String(count));

    const cartTotals = main.locator("aside dl");

    await expect(cartTotals).toBeVisible();

    const expected = await cartTotals.innerText();

    await page.goto(`${base}/checkout`);

    const panel = desktopSummary(page);

    await expect(panel.locator("dl")).toHaveText(expected, {
      useInnerText: true,
    });

    await expect(panel.locator("summary")).toContainText(
      `(${count})`,
    );

    const amount = count === 1 ? "129.90" : "259.80";

    await expect(
      page.locator('main form button[type="submit"]'),
    ).toContainText(amount);

    console.log(`PASS: Cart and Checkout match for ${count} items`);
  }
});


test("paid shipping matches cart and checkout", async ({ page }) => {
  await page.setViewportSize({
    width: 1440,
    height: 900,
  });

  await page.goto(`${base}/p/t-shirt-classic`);

  await page.getByRole("main").getByRole("button", {
    name: "Add to cart",
    exact: true,
  }).click();

  await page.waitForURL(`${base}/cart`);

  const cartTotals = page.locator("main aside dl");

  await expect(cartTotals).toBeVisible();
  await expect(cartTotals).toContainText("29.90");
  await expect(cartTotals).toContainText("9.00");
  await expect(cartTotals).toContainText("2.91");
  await expect(cartTotals).toContainText("38.90");

  const expected = await cartTotals.innerText();

  await page.goto(`${base}/checkout`);

  const desktop = desktopSummary(page);

  await expect(desktop).toBeVisible();

  await expect(desktop.locator("dl")).toHaveText(
    expected,
    { useInnerText: true },
  );

  await expect(
    page.locator('main form button[type="submit"]'),
  ).toContainText("38.90");

  await page.setViewportSize({
    width: 390,
    height: 844,
  });

  const mobile = mobileSummary(page);

  await expect(mobile).toBeVisible();
  await expect(desktop).toBeHidden();

  await expect(
    mobile.locator("summary"),
  ).toContainText("38.90");

  await mobile.locator("summary").click();

  await expect(mobile.locator("dl")).toBeVisible();

  await expect(mobile.locator("dl")).toHaveText(
    expected,
    { useInnerText: true },
  );

  await expect(
    page.locator('main form button[type="submit"]'),
  ).toContainText("38.90");

  console.log(
    "PASS: Paid shipping matches Cart, Desktop and Mobile Checkout",
  );
});


test("large checkout cart scrolls internally", async ({ page }) => {
  test.setTimeout(90000);

  const errors: string[] = [];

  page.on("pageerror", (error) => {
    errors.push(error.message);
  });

  await page.setViewportSize({
    width: 1440,
    height: 900,
  });

  const products = [
    "t-shirt-classic",
    "windjacke-ridge",
    "leggings-flow",
    "kinder-hoodie",
    "hoodie-hilltop",
    "sport-top-move",
    "trainingsjacke",
    "jogginghose-basic",
  ];

  for (const slug of products) {
    await page.goto(`${base}/p/${slug}`);

    await page.getByRole("main").getByRole("button", {
      name: "Add to cart",
      exact: true,
    }).click();

    await page.waitForURL(`${base}/cart`);
  }

  const cartTotals = page.locator("main aside dl");

  await expect(cartTotals).toBeVisible();

  const expected = await cartTotals.innerText();

  await page.goto(`${base}/checkout`);

  const sizes = [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
  ];

  for (const size of sizes) {
    await page.setViewportSize(size);

    const desktop = size.width >= 1280;

    const panel = desktop
      ? desktopSummary(page)
      : mobileSummary(page);

    const details = desktop
      ? panel.locator("details")
      : panel;

    const trigger = details.locator("summary");

    await expect(panel).toBeVisible();

    await expect(trigger).toContainText("(8)");

    if (await details.getAttribute("open") === null) {
      await trigger.click();
    }

    const list = details.locator("ul");

    await expect(list).toBeVisible();
    await expect(list.locator("li")).toHaveCount(8);
    await expect(list.locator("img")).toHaveCount(8);

    const scrollArea = list.locator("..");

    const geometry = await scrollArea.evaluate((el) => ({
      clientHeight: el.clientHeight,
      scrollHeight: el.scrollHeight,
      overflowY: getComputedStyle(el).overflowY,
    }));

    expect(geometry.clientHeight).toBeGreaterThan(0);

    expect(geometry.scrollHeight)
      .toBeGreaterThan(geometry.clientHeight);

    expect(["auto", "scroll"])
      .toContain(geometry.overflowY);

    await scrollArea.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });

    await expect.poll(() =>
      scrollArea.evaluate((el) =>
        Math.abs(
          el.scrollHeight -
          el.clientHeight -
          el.scrollTop,
        ),
      ),
    ).toBeLessThanOrEqual(2);

    await expect(panel.locator("dl")).toBeVisible();

    await expect(panel.locator("dl")).toHaveText(
      expected,
      { useInnerText: true },
    );

    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth + 1,
    );

    expect(overflow).toBe(false);

    await trigger.click();

    await expect(list).toBeHidden();

    if (desktop) {
      await expect(panel.locator("dl")).toBeVisible();
    }

    console.log(
      `PASS: 8 products, internal scroll, ${size.width}x${size.height}`,
    );
  }

  expect(errors).toEqual([]);
});
