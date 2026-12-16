import { expect, test } from "@playwright/test";

const locales = ["de", "fr", "it", "en"] as const;
const widths = [1920, 1440, 1280, 1024] as const;

for (const locale of locales) {
  for (const width of widths) {
    test(`${locale}: Account address geometry at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({
        width,
        height: 900,
      });

      const response = await page.goto(
        `http://localhost:3000/s/demo/${locale}/account`,
      );

      expect(response?.status()).toBe(200);

      const firstName = page.locator(
        'input[autocomplete="given-name"]:visible',
      );

      const lastName = page.locator(
        'input[autocomplete="family-name"]:visible',
      );

      const postcode = page.locator(
        'input[name="zip"]:visible',
      );

      const city = page.locator(
        'input[name="city"]:visible',
      );

      const street = page.locator(
        'input[name="street"]:visible',
      );

      const addressDetails = page.locator(
        'input[autocomplete="address-line2"]:visible',
      );

      const country = page.locator(
        'section:visible input[type="hidden"][name="country"]',
      ).locator("..").locator("button").first();

      await expect(firstName).toBeVisible();
      await expect(lastName).toBeVisible();
      await expect(postcode).toBeVisible();
      await expect(city).toBeVisible();
      await expect(street).toBeVisible();
      await expect(addressDetails).toBeVisible();
      await expect(country).toBeVisible();

      await page.evaluate(() => document.fonts.ready);

      const first = (await firstName.boundingBox())!;
      const last = (await lastName.boundingBox())!;
      const zip = (await postcode.boundingBox())!;
      const town = (await city.boundingBox())!;
      const road = (await street.boundingBox())!;
      const extra = (await addressDetails.boundingBox())!;
      const nation = (await country.boundingBox())!;

      expect(Math.abs(first.width - last.width))
        .toBeLessThanOrEqual(2);

      expect(Math.abs(zip.width - town.width))
        .toBeLessThanOrEqual(2);

      expect(Math.abs(zip.y - town.y))
        .toBeLessThanOrEqual(2);

      expect(Math.abs(first.y - last.y))
        .toBeLessThanOrEqual(2);

      expect(Math.abs(nation.width - road.width))
        .toBeLessThanOrEqual(2);

      expect(Math.abs(road.width - extra.width))
        .toBeLessThanOrEqual(2);

      expect(Math.abs(nation.x - road.x))
        .toBeLessThanOrEqual(2);

      expect(Math.abs(road.x - extra.x))
        .toBeLessThanOrEqual(2);

      expect(nation.y).toBeLessThan(zip.y);
      expect(zip.y).toBeLessThan(road.y);
      expect(road.y).toBeLessThan(extra.y);

      // Extended geometry acceptance.
      await expect(page.locator("html"))
        .toHaveAttribute("lang", locale);

      const contact = firstName.locator(
        "xpath=ancestor::section[1]",
      );

      const address = street.locator(
        "xpath=ancestor::section[1]",
      );

      const salutations = contact.locator(
        "fieldset button[aria-pressed]",
      );

      const email = contact.locator(
        'input[name="email"]:visible',
      );

      const phone = contact.locator(
        '[class~="group/phone"]:visible',
      );

      await expect(salutations).toHaveCount(2);
      await expect(email).toHaveCount(1);
      await expect(phone).toHaveCount(1);

      for (const field of [
        firstName, lastName, postcode, city,
        street, addressDetails, country,
      ]) {
        await expect(field).toHaveCount(1);
      }

      const left = (await contact.boundingBox())!;
      const right = (await address.boundingBox())!;
      const mr = (await salutations.nth(0).boundingBox())!;
      const ms = (await salutations.nth(1).boundingBox())!;
      const mail = (await email.boundingBox())!;
      const tel = (await phone.boundingBox())!;

      const aligned = (a: number, b: number) =>
        expect(Math.abs(a - b)).toBeLessThanOrEqual(2);

      aligned(left.width, right.width);
      aligned(left.y, right.y);

      expect(right.x).toBeGreaterThanOrEqual(
        left.x + left.width,
      );

      aligned(mr.width, ms.width);
      aligned(mr.y, ms.y);

      aligned(mr.y, nation.y);
      aligned(first.y, zip.y);
      aligned(mail.y, road.y);
      aligned(tel.y, extra.y);

      aligned(mail.width, left.width);
      aligned(tel.width, left.width);
      aligned(nation.width, right.width);

      for (const box of [
        mr, ms, first, last, mail, tel,
        nation, zip, town, road, extra,
      ]) {
        expect(box.height).toBeGreaterThanOrEqual(39.5);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width)
          .toBeLessThanOrEqual(width + 1);
      }

      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );

      expect(overflow).toBeLessThanOrEqual(1);
    });
  }
}
