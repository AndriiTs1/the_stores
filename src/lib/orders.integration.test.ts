import { randomUUID } from "node:crypto";
import { assertDatabaseOperation } from "../../prisma/database-environment-guard";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";

import type { CartLine } from "./cart";
import type { Store } from "./tenant";

const enabled = process.env.RUN_ORDER_INTEGRATION === "1";

describe.skipIf(!enabled)("PostgreSQL order integration", () => {
  let db: typeof import("./db").db;
  let orders: typeof import("./orders");

  const runId = randomUUID();
  const storeIds: string[] = [];

  beforeAll(async () => {
    const raw = process.env.INTEGRATION_DATABASE_URL;

    if (!raw) {
      throw new Error("INTEGRATION_DATABASE_URL_REQUIRED");
    }

    assertDatabaseOperation({
      ...process.env,
      DATABASE_URL: raw,
    }, "test");

    process.env.DATABASE_URL = raw;

    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_WEBHOOK_SECRET;

    db = (await import("./db")).db;
    orders = await import("./orders");
  }, 30000);

  afterAll(async () => {
    if (!db) return;

    try {
      for (const storeId of storeIds) {
        await db.$transaction(async tx => {
          const ownedStore = await tx.store.findFirst({
            where: {
              id: storeId,
              slug: { startsWith: `integration-${runId}-` },
            },
            select: { id: true },
          });

          if (!ownedStore) {
            throw new Error("INTEGRATION_CLEANUP_SCOPE_MISMATCH");
          }


          await tx.order.deleteMany({ where: { storeId } });
          await tx.product.deleteMany({ where: { storeId } });
          await tx.customer.deleteMany({ where: { storeId } });
          await tx.location.deleteMany({ where: { storeId } });
          await tx.seller.deleteMany({ where: { storeId } });
          await tx.store.deleteMany({
            where: {
              id: storeId,
              slug: { startsWith: `integration-${runId}-` },
            },
          });
        });
      }
    } finally {
      await db.$disconnect();
    }
  }, 60000);

  async function fixture(quantities: number[] = [3]) {
    const store = await db.store.create({
      data: {
        slug: `integration-${runId}-${randomUUID()}`,
        name: "Integration test store",
      },
    });

    storeIds.push(store.id);

    const seller = await db.seller.create({
      data: {
        storeId: store.id,
        type: "HOUSE",
        name: "Integration seller",
        slug: "house",
      },
    });

    const product = await db.product.create({
      data: {
        storeId: store.id,
        sellerId: seller.id,
        slug: "test-product",
        title: { en: "Integration product" },
        status: "ACTIVE",
        images: [],
        optionNames: [],
      },
    });

    const variant = await db.productVariant.create({
      data: {
        productId: product.id,
        sku: `TEST-${randomUUID()}`,
        price: 10000,
        options: {},
      },
    });

    const levels = [];

    for (const [index, quantity] of quantities.entries()) {
      const location = await db.location.create({
        data: {
          storeId: store.id,
          name: `Test location ${index + 1}`,
          sellsOnline: true,
        },
      });

      levels.push(await db.inventoryLevel.create({
        data: {
          variantId: variant.id,
          locationId: location.id,
          quantity,
        },
      }));
    }

    const line: CartLine = {
      variantId: variant.id,
      productSlug: product.slug,
      title: "Integration product",
      sku: variant.sku,
      options: {},
      unitPrice: 10000,
      quantity: 1,
      lineTotal: 10000,
      available: quantities.reduce((a, b) => a + b, 0),
    };

    return { store, variant, levels, line };
  }

  function input(
    store: Store,
    line: CartLine,
    quantity = 1,
  ) {
    return {
      store,
      locale: "en",
      email: `${randomUUID()}@example.invalid`,
      address: {
        name: "Test Customer",
        street: "Via Test 10",
        zip: "6900",
        city: "Lugano",
        country: "CH",
      },
      lines: [{
        ...line,
        quantity,
        lineTotal: line.unitPrice * quantity,
      }],
      checkout: {
        key: randomUUID(),
        fingerprint: randomUUID(),
        paymentOrigin: "https://example.invalid",
      },
    };
  }

  async function stock(variantId: string) {
    const result = await db.inventoryLevel.aggregate({
      where: { variantId },
      _sum: { quantity: true },
    });

    return result._sum.quantity ?? 0;
  }

  async function orderCount(storeId: string) {
    return db.order.count({ where: { storeId } });
  }

  it("creates an order and reserves stock", async () => {
    const f = await fixture([3]);

    const order = await orders.createPendingOrder(
      input(f.store, f.line),
    );

    expect(order.status).toBe("PENDING");
    expect(order.total).toBe(10000);
    expect(order.shipping).toBe(0);
    expect(order.items).toHaveLength(1);
    expect(order.items[0].stockAllocation).toEqual([
      { levelId: f.levels[0].id, quantity: 1 },
    ]);

    expect(await stock(f.variant.id)).toBe(2);
    expect(await orderCount(f.store.id)).toBe(1);
  }, 30000);

  it("deduplicates concurrent identical checkouts", async () => {
    const f = await fixture([3]);
    const request = input(f.store, f.line);

    const results = await Promise.allSettled([
      orders.createPendingOrder(request),
      orders.createPendingOrder(request),
    ]);

    expect(results.every(r => r.status === "fulfilled"))
      .toBe(true);

    const ids = results.flatMap(r =>
      r.status === "fulfilled" ? [r.value.id] : [],
    );

    expect(new Set(ids).size).toBe(1);
    expect(await orderCount(f.store.id)).toBe(1);
    expect(await stock(f.variant.id)).toBe(2);

    const store = await db.store.findUniqueOrThrow({
      where: { id: f.store.id },
    });

    expect(store.orderCounter)
      .toBe(f.store.orderCounter + 1);
  }, 30000);

  it("prevents overselling the last unit", async () => {
    const f = await fixture([1]);

    const results = await Promise.allSettled([
      orders.createPendingOrder(input(f.store, f.line)),
      orders.createPendingOrder(input(f.store, f.line)),
    ]);

    expect(results.filter(r => r.status === "fulfilled"))
      .toHaveLength(1);

    const rejected = results.filter(r => r.status === "rejected");

    expect(rejected).toHaveLength(1);

    for (const result of rejected) {
      expect(result.reason).toBeInstanceOf(orders.OutOfStockError);
    }

    expect(await stock(f.variant.id)).toBe(0);
    expect(await orderCount(f.store.id)).toBe(1);
  }, 30000);

  it("rolls back a reservation when a later line fails", async () => {
    const f = await fixture([3]);
    const request = input(f.store, f.line);

    const missingVariantId = `${f.variant.id}z`;

    request.lines.push({
      ...f.line,
      variantId: missingVariantId,
      sku: "MISSING",
    });

    expect(
      f.variant.id.localeCompare(missingVariantId),
    ).toBeLessThan(0);

    await expect(orders.createPendingOrder(request))
      .rejects.toBeInstanceOf(orders.OutOfStockError);

    expect(await stock(f.variant.id)).toBe(3);
    expect(await orderCount(f.store.id)).toBe(0);

    expect(await db.customer.count({
      where: { storeId: f.store.id },
    })).toBe(0);

    const store = await db.store.findUniqueOrThrow({
      where: { id: f.store.id },
    });

    expect(store.orderCounter).toBe(f.store.orderCounter);
  }, 30000);

  it("reserves from multiple locations", async () => {
    const f = await fixture([3, 2]);

    const order = await orders.createPendingOrder(
      input(f.store, f.line, 4),
    );

    expect(order.items[0].stockAllocation).toEqual([
      { levelId: f.levels[0].id, quantity: 3 },
      { levelId: f.levels[1].id, quantity: 1 },
    ]);

    expect(await stock(f.variant.id)).toBe(1);
  }, 30000);

  it("cancels a concurrent request only once", async () => {
    const f = await fixture([3]);

    const order = await orders.createPendingOrder(
      input(f.store, f.line),
    );

    const results = await Promise.allSettled([
      orders.cancelPendingOrder(order.id),
      orders.cancelPendingOrder(order.id),
    ]);

    expect(results).toEqual(expect.arrayContaining([
      { status: "fulfilled", value: true },
      { status: "fulfilled", value: false },
    ]));

    expect(await stock(f.variant.id)).toBe(3);

    const saved = await db.order.findUniqueOrThrow({
      where: { id: order.id },
    });

    expect(saved.status).toBe("CANCELLED");
  }, 30000);

  it("restores the exact original locations", async () => {
    const f = await fixture([3, 2]);

    const order = await orders.createPendingOrder(
      input(f.store, f.line, 4),
    );

    expect(await orders.cancelPendingOrder(order.id))
      .toBe(true);

    for (const level of f.levels) {
      const saved = await db.inventoryLevel.findUniqueOrThrow({
        where: { id: level.id },
      });

      expect(saved.quantity).toBe(level.quantity);
    }

    expect(await orders.cancelPendingOrder(order.id))
      .toBe(false);

    expect(await stock(f.variant.id)).toBe(5);
  }, 30000);

  it("rejects inventory belonging to another store", async () => {
    const a = await fixture([3]);
    const b = await fixture([3]);

    await expect(
      orders.createPendingOrder(input(a.store, b.line)),
    ).rejects.toBeInstanceOf(orders.OutOfStockError);

    expect(await stock(a.variant.id)).toBe(3);
    expect(await stock(b.variant.id)).toBe(3);
    expect(await orderCount(a.store.id)).toBe(0);
    expect(await orderCount(b.store.id)).toBe(0);
  }, 30000);

  it("allows only one payment or cancellation transition", async () => {
    const f = await fixture([3]);

    const order = await orders.createPendingOrder(
      input(f.store, f.line),
    );

    const results = await Promise.allSettled([
      orders.markOrderPaid(
        order.id,
        "test",
        `integration-${randomUUID()}`,
      ),
      orders.cancelPendingOrder(order.id),
    ]);

    expect(results.every(r => r.status === "fulfilled"))
      .toBe(true);

    const saved = await db.order.findUniqueOrThrow({
      where: { id: order.id },
    });

    expect(["PAID", "CANCELLED"]).toContain(saved.status);

    expect(await stock(f.variant.id))
      .toBe(saved.status === "PAID" ? 2 : 3);

    const payment = results[0];
    const cancellation = results[1];

    if (
      payment.status === "fulfilled" &&
      cancellation.status === "fulfilled"
    ) {
      expect(
        payment.value.count + Number(cancellation.value),
      ).toBe(1);
    }
  }, 30000);

  it("prevents test payment from replacing Stripe binding", async () => {
    const f = await fixture([3]);
    const order = await orders.createPendingOrder(
      input(f.store, f.line),
    );

    const ref = `cs_test_${randomUUID()}`;

    await db.order.update({
      where: { id: order.id },
      data: {
        paymentProvider: "stripe",
        paymentRef: ref,
      },
    });

    const result = await orders.markOrderPaid(
      order.id,
      "test",
      `test_${order.id}`,
    );

    expect(result.count).toBe(0);

    const saved = await db.order.findUniqueOrThrow({
      where: { id: order.id },
    });

    expect(saved.status).toBe("PENDING");
    expect(saved.paymentProvider).toBe("stripe");
    expect(saved.paymentRef).toBe(ref);
    expect(saved.paidAt).toBeNull();
    expect(await stock(f.variant.id)).toBe(2);
  }, 30000);

  it("rejects a mismatched Stripe payment reference", async () => {
    const f = await fixture([3]);
    const order = await orders.createPendingOrder(
      input(f.store, f.line),
    );

    const ref = `cs_test_${randomUUID()}`;

    await db.order.update({
      where: { id: order.id },
      data: {
        paymentProvider: "stripe",
        paymentRef: ref,
      },
    });

    const result = await orders.markOrderPaid(
      order.id,
      "stripe",
      `cs_test_${randomUUID()}`,
    );

    expect(result.count).toBe(0);

    const saved = await db.order.findUniqueOrThrow({
      where: { id: order.id },
    });

    expect(saved.status).toBe("PENDING");
    expect(saved.paymentRef).toBe(ref);
    expect(saved.paidAt).toBeNull();
    expect(await stock(f.variant.id)).toBe(2);
  }, 30000);

  it("accepts matching Stripe payment only once", async () => {
    const f = await fixture([3]);
    const order = await orders.createPendingOrder(
      input(f.store, f.line),
    );

    const ref = `cs_test_${randomUUID()}`;

    await db.order.update({
      where: { id: order.id },
      data: {
        paymentProvider: "stripe",
        paymentRef: ref,
      },
    });

    const results = await Promise.all([
      orders.markOrderPaid(order.id, "stripe", ref),
      orders.markOrderPaid(order.id, "stripe", ref),
    ]);

    expect(results.map(r => r.count).sort())
      .toEqual([0, 1]);

    const saved = await db.order.findUniqueOrThrow({
      where: { id: order.id },
    });

    expect(saved.status).toBe("PAID");
    expect(saved.paymentRef).toBe(ref);
    expect(saved.paidAt).not.toBeNull();
    expect(await stock(f.variant.id)).toBe(2);
    expect(await orders.cancelPendingOrder(order.id, ref))
      .toBe(false);
  }, 30000);

  it("prevents payment after cancellation", async () => {
    const f = await fixture([3]);
    const order = await orders.createPendingOrder(
      input(f.store, f.line),
    );

    expect(await orders.cancelPendingOrder(order.id))
      .toBe(true);

    const result = await orders.markOrderPaid(
      order.id,
      "test",
      `test_${order.id}`,
    );

    expect(result.count).toBe(0);

    const saved = await db.order.findUniqueOrThrow({
      where: { id: order.id },
    });

    expect(saved.status).toBe("CANCELLED");
    expect(saved.paymentProvider).toBeNull();
    expect(saved.paymentRef).toBeNull();
    expect(saved.paidAt).toBeNull();
    expect(await stock(f.variant.id)).toBe(3);
  }, 30000);

  it("preserves stock during concurrent multi-location reservations", async () => {
    const f = await fixture([3, 3]);

    const results = await Promise.allSettled([
      orders.createPendingOrder(input(f.store, f.line, 4)),
      orders.createPendingOrder(input(f.store, f.line, 4)),
    ]);

    const successful = results.filter(
      result => result.status === "fulfilled",
    );

    const rejected = results.filter(
      result => result.status === "rejected",
    );

    expect(successful).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    for (const result of rejected) {
      expect(result.reason)
        .toBeInstanceOf(orders.OutOfStockError);
    }

    expect(await stock(f.variant.id)).toBe(2);
    expect(await orderCount(f.store.id)).toBe(1);

    const levels = await db.inventoryLevel.findMany({
      where: { variantId: f.variant.id },
    });

    expect(levels.every(level => level.quantity >= 0))
      .toBe(true);
  }, 30000);

  it("preserves stock during concurrent reservation and restoration", async () => {
    const f = await fixture([6, 6]);

    const original = await orders.createPendingOrder(
      input(f.store, f.line, 7),
    );

    expect(await stock(f.variant.id)).toBe(5);

    const results = await Promise.allSettled([
      orders.cancelPendingOrder(original.id),
      orders.createPendingOrder(input(f.store, f.line, 4)),
    ]);

    expect(results[0].status).toBe("fulfilled");
    expect(results[1].status).toBe("fulfilled");

    if (
      results[0].status !== "fulfilled" ||
      results[1].status !== "fulfilled"
    ) {
      throw new Error("CONCURRENT_INVENTORY_FAILURE");
    }

    expect(results[0].value).toBe(true);
    expect(await stock(f.variant.id)).toBe(8);
    expect(await orderCount(f.store.id)).toBe(2);

    const levels = await db.inventoryLevel.findMany({
      where: { variantId: f.variant.id },
    });

    expect(levels.every(level => level.quantity >= 0))
      .toBe(true);

    expect(await orders.cancelPendingOrder(
      results[1].value.id,
    )).toBe(true);

    expect(await stock(f.variant.id)).toBe(12);
  }, 30000);

  it("prevents overselling under five concurrent checkouts", async () => {
    const f = await fixture([3, 2]);

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        orders.createPendingOrder(
          input(f.store, f.line, 5),
        ),
      ),
    );

    const successful = results.filter(
      result => result.status === "fulfilled",
    );

    const rejected = results.filter(
      result => result.status === "rejected",
    );

    expect(successful).toHaveLength(1);
    expect(rejected).toHaveLength(4);

    for (const result of rejected) {
      expect(result.reason)
        .toBeInstanceOf(orders.OutOfStockError);
    }

    expect(await stock(f.variant.id)).toBe(0);
    expect(await orderCount(f.store.id)).toBe(1);

    const levels = await db.inventoryLevel.findMany({
      where: { variantId: f.variant.id },
    });

    expect(levels.every(level => level.quantity === 0))
      .toBe(true);
  }, 30000);
});
