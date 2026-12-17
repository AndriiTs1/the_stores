import { expect, test, type Page } from "@playwright/test";

const STORE = "/s/demo";
const HEADER = '[data-tablet-header="true"]';
const TRIGGER = `${HEADER} button[aria-haspopup="dialog"]`;
const DIALOG = '[role="dialog"][data-side][data-align]';

const geometry = (page: Page) =>
  page.locator(HEADER).evaluate(header =>
    [...header.querySelectorAll("a, button, input")]
      .filter(el => el.getClientRects().length > 0)
      .map(el => {
        const r = el.getBoundingClientRect();
        return {
          x: Math.round(r.x),
          y: Math.round(r.y),
          width: Math.round(r.width),
          height: Math.round(r.height),
        };
      })
  );

test.describe("Tablet header", () => {
  test.use({ viewport: { width: 768, height: 1024 } });

  test("four locales preserve geometry, URL, cookie and scroll", async ({ page, context }) => {
    await page.goto(
      `${STORE}/de/collections/herren?test=tablet#tablet-check`,
      { waitUntil: "networkidle" }
    );

    await page.evaluate(() => window.scrollTo(0, 300));

    const before = await geometry(page);
    const scrollY = await page.evaluate(() => window.scrollY);

    expect(before).toHaveLength(12);
    expect(scrollY).toBeGreaterThan(0);

    for (const box of before) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }

    const documents: string[] = [];

    page.on("request", request => {
      if (request.resourceType() === "document") {
        documents.push(request.url());
      }
    });

    for (const locale of ["fr", "it", "en", "de"]) {
      await page.locator(TRIGGER).click();
      await page.locator(DIALOG)
        .locator(`a[hreflang="${locale}"]`).click();

      await expect(page).toHaveURL(
        new RegExp(`/${locale}/collections/herren\\?test=tablet#tablet-check$`)
      );

      await expect(page.locator("html"))
        .toHaveAttribute("lang", locale);

      await expect(page.locator(DIALOG)).toBeHidden();
      await page.waitForLoadState("networkidle");

      expect(await geometry(page)).toEqual(before);

      expect(Math.abs(
        await page.evaluate(() => window.scrollY) - scrollY
      )).toBeLessThanOrEqual(5);

      expect((await context.cookies()).find(
        cookie => cookie.name === "NEXT_LOCALE"
      )?.value).toBe(locale);

      expect(await page.evaluate(
        () => document.documentElement.scrollWidth
      )).toBe(768);
    }

    expect(documents).toEqual([]);
  });

  test("selecting the current locale closes the dropdown", async ({ page }) => {
    await page.goto(`${STORE}/de`, { waitUntil: "networkidle" });
    await page.locator(TRIGGER).click();

    const current = page.locator(DIALOG)
      .locator('a[hreflang="de"]');

    await expect(current).toHaveAttribute("aria-current", "true");
    await current.click();
    await expect(page.locator(DIALOG)).toBeHidden();
    await expect(page).toHaveURL(/\/s\/demo\/de$/);
  });

  for (const width of [767, 1024]) {
    test(`dropdown closes when resized to ${width}px`, async ({ page }) => {
      await page.goto(`${STORE}/de`, { waitUntil: "networkidle" });
      await page.locator(TRIGGER).click();
      await expect(page.locator(DIALOG)).toBeVisible();

      await page.setViewportSize({ width, height: 1024 });

      await expect(page.locator(TRIGGER)).toBeHidden();
      await expect(page.locator(DIALOG)).toBeHidden();

      await page.setViewportSize({ width: 768, height: 1024 });

      await expect(page.locator(TRIGGER)).toBeVisible();
      await expect(page.locator(DIALOG)).toBeHidden();
    });
  }

  test("keyboard follows the visual header rows", async ({ page, browserName }) => {
    await page.goto(`${STORE}/de`, { waitUntil: "networkidle" });

    await page.locator(HEADER).getByRole("link", {
      name: "The stores"
    }).focus();

    const rows: number[] = [];

    for (let i = 0; i < 12; i++) {
      rows.push(await page.evaluate(() => {
        const el = document.activeElement;
        if (!el?.closest('[data-tablet-header="true"]')) {
          throw new Error("Focus left the header");
        }
        return Math.round(el.getBoundingClientRect().y);
      }));

      // WebKit uses Option+Tab for full keyboard navigation.
      if (i < 11) {
        await page.keyboard.press(
          browserName === "webkit" ? "Alt+Tab" : "Tab"
        );
      }
    }

    expect(rows).toEqual([...rows].sort((a, b) => a - b));
  });
});


const headerSlots = (page: Page) =>
  page.locator("header").first().locator("[data-header-slot]");

const compactOrder = ["logo", "actions", "search", "navigation"];
const desktopOrder = ["logo", "navigation", "search", "actions"];

async function expectHeaderOrder(page: Page, expected: string[]) {
  await expect.poll(async () =>
    headerSlots(page).evaluateAll(elements =>
      elements.map(el => el.getAttribute("data-header-slot"))
    )
  ).toEqual(expected);
}

async function expectNoOverflow(page: Page, width: number) {
  expect(await page.evaluate(
    () => document.documentElement.scrollWidth
  )).toBe(width);
}

test.describe("Responsive header regression", () => {
  for (const width of [1024, 1440]) {
    test(`initial ${width}px keyboard follows visual order`, async ({
      page, browserName
    }) => {
      await page.setViewportSize({ width, height: 1024 });
      await page.goto(`${STORE}/de`, { waitUntil: "networkidle" });

      await expectHeaderOrder(
        page, width >= 1280 ? desktopOrder : compactOrder
      );

      const header = page.locator(HEADER);

      await header.getByRole("link", {
        name: "The stores"
      }).focus();

      const positions: { x: number; y: number }[] = [];

      for (let i = 0; i < 15; i++) {
        positions.push(await header.evaluate(el => {
          const active = document.activeElement;

          if (!active || !el.contains(active)) {
            throw new Error("Focus left the header");
          }

          const r = active.getBoundingClientRect();

          return {
            x: Math.round(r.x),
            y: Math.round(r.y),
          };
        }));

        if (i < 14) {
          await page.keyboard.press(
            browserName === "webkit" ? "Alt+Tab" : "Tab"
          );
        }
      }

      for (let i = 1; i < positions.length; i++) {
        const a = positions[i - 1];
        const b = positions[i];

        if (width >= 1280) {
          expect(b.x).toBeGreaterThanOrEqual(a.x);
        } else {
          expect(
            b.y >= a.y - 16 &&
            (Math.abs(b.y - a.y) > 16 || b.x >= a.x)
          ).toBe(true);
        }
      }

      await expectNoOverflow(page, width);
    });
  }

  for (const initial of [768, 1440]) {
    test(`initial ${initial}px preserves search and focus on resize`, async ({
      page
    }) => {
      const errors: string[] = [];

      page.on("pageerror", error => {
        errors.push(error.message);
      });

      page.on("console", message => {
        if (
          message.type() === "error" &&
          /hydrat|did not match|server rendered/i.test(message.text())
        ) {
          errors.push(message.text());
        }
      });

      await page.setViewportSize({
        width: initial, height: 1024
      });

      await page.goto(`${STORE}/de`, {
        waitUntil: "networkidle"
      });

      await expectHeaderOrder(
        page, initial >= 1280 ? desktopOrder : compactOrder
      );

      const search = page.locator(HEADER)
        .locator('form[role="search"] input');

      await search.fill("Responsive regression");
      await search.focus();

      const original = await search.elementHandle();

      try {
        for (const width of [768, 1024, 1280, 1440, 820, 768]) {
          await page.setViewportSize({
            width, height: 1024
          });

          await expectHeaderOrder(
            page, width >= 1280 ? desktopOrder : compactOrder
          );

          await expect(search).toHaveValue("Responsive regression");
          await expect(search).toBeFocused();

          expect(await original.evaluate(el =>
            el === document.querySelector(
              '[data-tablet-header="true"] form[role="search"] input'
            )
          )).toBe(true);

          await expectNoOverflow(page, width);
        }

        expect(errors).toEqual([]);
      } finally {
        await original.dispose();
      }
    });
  }

  test("partner header preserves original slot order on resize", async ({
    page
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });

    await page.goto("/s/avenue/de", {
      waitUntil: "networkidle"
    });

    const header = page.locator("header").first();
    const search = header.locator('form[role="search"] input');

    await search.fill("Partner regression");

    const original = await search.elementHandle();

    try {
      for (const width of [768, 1024, 1280, 1440, 768]) {
        await page.setViewportSize({ width, height: 1024 });

        await expectHeaderOrder(page, desktopOrder);
        await expect(search).toHaveValue("Partner regression");
        await expect(search).toBeFocused();

        expect(await original.evaluate(el =>
          el === document.querySelector(
            'header form[role="search"] input'
          )
        )).toBe(true);

        await expect(page.locator(HEADER)).toHaveCount(0);
        await expectNoOverflow(page, width);
      }
    } finally {
      await original.dispose();
    }
  });
});
