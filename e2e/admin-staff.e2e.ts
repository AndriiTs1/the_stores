import { expect, test } from "@playwright/test";
import {
  createAdminHttpTestFixture,
} from "../src/lib/admin-http-test-fixture";

test.describe("STAFF administrative browser acceptance", () => {
  test.skip(
    process.env.RUN_ADMIN_HTTP_DEV_TESTS !== "1",
    "Explicit DEV acceptance required",
  );

  test("authenticated STAFF can read but cannot edit", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(120000);

    expect(baseURL).toBe("http://localhost:3000");

    const fixture = await createAdminHttpTestFixture("STAFF");

    try {
      const { db, storeId, userId } = fixture;

      const membership = await db.storeMembership.findMany({
        where: { userId },
      });

      expect(membership).toHaveLength(1);
      expect(membership[0].storeId).toBe(storeId);
      expect(membership[0].role).toBe("STAFF");

      expect(await db.platformMembership.count({
        where: { userId },
      })).toBe(0);

      const product = await db.product.findFirstOrThrow({
        where: { storeId },
        select: { id: true },
      });

      const order = await db.order.findFirstOrThrow({
        where: {
          storeId,
          status: { in: ["PENDING", "PAID"] },
        },
        select: { id: true },
      });

      const base = "/s/demo/admin";

      await page.goto("/login");

      const response = await page.request.post(
        "/api/auth/sign-in/email",
        {
          headers: {
            Origin: "http://localhost:3000",
          },
          data: {
            email: fixture.email,
            password: fixture.password,
          },
        },
      );

      expect(response.status()).toBe(200);

      // Dashboard.
      expect((await page.goto(base))?.status()).toBe(200);

      await expect(
        page.getByRole("heading", {
          name: "Dashboard",
          exact: true,
        }),
      ).toBeVisible();

      // Products list.
      expect(
        (await page.goto(`${base}/products`))?.status(),
      ).toBe(200);

      await expect(
        page.getByRole("heading", {
          name: "Products",
          exact: true,
        }),
      ).toBeVisible();

      // Product detail.
      expect(
        (await page.goto(
          `${base}/products/${product.id}`,
        ))?.status(),
      ).toBe(200);

      await expect(
        page.getByText("Read-only", { exact: true }),
      ).toBeVisible();

      await expect(
        page.getByRole("button", { name: /save/i }),
      ).toHaveCount(0);

      const editableFields = await page.locator(
        'main input:not([type="hidden"]):not([readonly]):not([disabled]), ' +
        'main textarea:not([readonly]):not([disabled]), ' +
        'main select:not([disabled]), ' +
        'main [contenteditable="true"]',
      ).count();

      expect(editableFields).toBe(0);

      // Orders list.
      expect(
        (await page.goto(`${base}/orders`))?.status(),
      ).toBe(200);

      await expect(
        page.getByRole("heading", {
          name: "Orders",
          exact: true,
        }),
      ).toBeVisible();

      // Order detail with an actionable status.
      expect(
        (await page.goto(
          `${base}/orders/${order.id}`,
        ))?.status(),
      ).toBe(200);

      await expect(
        page.getByText("Read-only", { exact: true }),
      ).toBeVisible();

      await expect(
        page.locator("main select"),
      ).toHaveCount(0);

      await expect(
        page.getByRole("button", { name: /save/i }),
      ).toHaveCount(0);

      console.log("PASS: STAFF authenticated read-only workflow");
    } finally {
      try {
        await fixture.cleanup();

        const { db, userId, accountId, key } = fixture;

        expect(await db.user.count({
          where: { id: userId },
        })).toBe(0);

        expect(await db.account.count({
          where: { id: accountId },
        })).toBe(0);

        expect(await db.session.count({
          where: { userId },
        })).toBe(0);

        expect(await db.storeMembership.count({
          where: { userId },
        })).toBe(0);

        expect(await db.authThrottle.count({
          where: { key },
        })).toBe(0);

        console.log("PASS: Synthetic identity fully removed");
      } finally {
        await fixture.db.$disconnect();
      }
    }
  });
});
