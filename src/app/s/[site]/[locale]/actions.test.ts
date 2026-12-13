import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkoutMode } from "@/lib/payments";

// placeOrder with everything around it replaced: what matters is what it calls.
const orders = vi.hoisted(() => ({
  createPendingOrder: vi.fn(),
  markOrderPaid: vi.fn(),
  cancelPendingOrder: vi.fn(),
  createCheckoutSession: vi.fn(),
  clearCart: vi.fn(),
  orderUpdate: vi.fn(),
  expireSession: vi.fn(),
  setCookie: vi.fn(),
}));
vi.mock("@/lib/orders", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/orders")>()),
  createPendingOrder: orders.createPendingOrder,
  markOrderPaid: orders.markOrderPaid,
  cancelPendingOrder: orders.cancelPendingOrder,
}));
vi.mock("@/lib/payments", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/payments")>()),
  createCheckoutSession: orders.createCheckoutSession,
  getStripe: () => ({
    checkout: { sessions: { expire: orders.expireSession } },
  }),
}));
vi.mock("@/lib/db", () => ({
  db: {
    order: {
      updateMany: orders.orderUpdate,
      findUnique: vi.fn().mockResolvedValue(null),
    },
  },
}));
vi.mock("@/lib/inventory", () => ({ inventoryInclude: {}, onlineStock: () => 0 }));
vi.mock("@/lib/cart", () => ({
  clearCart: orders.clearCart,
  readCart: vi.fn(),
  writeCart: vi.fn(),
  getCartLines: vi.fn(async () => [{
    variantId: "v1",
    quantity: 1,
    unitPrice: 1000,
    title: "Test product",
    sku: "TEST-001",
    options: {},
    lineTotal: 1000,
  }]),
}));
vi.mock("@/lib/tenant", () => ({
  getBase: async () => "/s/demo",
  getStoreAndLocale: async () => ({ store: {
    id: "s1",
    slug: "demo",
    currency: "CHF",
    shippingFlat: 900,
    freeShippingFrom: 10000,
    vatRateBp: 810,
  }, locale: "de" }),
}));
const browserIdentity = vi.hoisted(() => ({
  token: undefined as string | undefined,
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "localhost:3000" }),
  cookies: async () => ({
    set: orders.setCookie,
    get: (name: string) =>
      name === "checkout_attempt_s1" &&
      browserIdentity.token
        ? { value: browserIdentity.token }
        : undefined,
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

const { placeOrderWithIdentity } = await import("./actions");
const { createCheckoutIdentity } = await import("@/lib/checkout-identity");
const { createCartIdentity } = await import("@/lib/checkout-cart-identity");

function placeOrder(
  site: string,
  locale: string,
  prev: Parameters<typeof placeOrderWithIdentity>[3],
  data: FormData,
) {
  const token = createCartIdentity(
    "s1",
    "a".repeat(64),
  );

  browserIdentity.token = token;

  return placeOrderWithIdentity(
    site,
    locale,
    token,
    prev,
    data,
  );
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(64));
  orders.orderUpdate.mockResolvedValue({ count: 1 });
});

afterEach(() => vi.unstubAllEnvs());

function form() {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    email: "a@b.ch",
    name: "Anna Muster",
    street: "Bahnhofstrasse 1",
    zip: "8001",
    city: "Zürich",
    country: "CH",
  }))
    f.set(k, v);
  return f;
}

describe("checkoutMode", () => {
  it("a Stripe key: real payment, anywhere", () => {
    expect(checkoutMode({ STRIPE_SECRET_KEY: "sk_test_x", VERCEL_ENV: "production" })).toBe("stripe");
  });
  it("no key: test mode locally, closed on a Vercel preview or production deployment", () => {
    expect(checkoutMode({})).toBe("closed");
    expect(checkoutMode({ NODE_ENV: "development" })).toBe("test");
    expect(checkoutMode({ NODE_ENV: "test" })).toBe("test");
    expect(checkoutMode({ NODE_ENV: "production" })).toBe("closed");
    expect(checkoutMode({
      NODE_ENV: "development",
      VERCEL_ENV: "development",
    })).toBe("test");
    expect(checkoutMode({
      NODE_ENV: "development",
      VERCEL_ENV: "preview",
    })).toBe("closed");
    expect(checkoutMode({ VERCEL_ENV: "preview" })).toBe("closed");
    expect(checkoutMode({ VERCEL_ENV: "production", STRIPE_SECRET_KEY: "" })).toBe("closed");
  });
});

describe("placeOrder without a Stripe key", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    orders.createPendingOrder.mockReset();
    orders.markOrderPaid.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  for (const env of ["preview", "production"]) {
    it(`on Vercel ${env}: refuses, creates no order and reserves no stock`, async () => {
      vi.stubEnv("VERCEL_ENV", env);
      await expect(placeOrder("demo", "de", {}, form())).resolves.toEqual({ closed: true });
      expect(orders.createPendingOrder).not.toHaveBeenCalled(); // it is what reserves the stock
      expect(orders.markOrderPaid).not.toHaveBeenCalled();
    });
  }

  it("locally: test mode still creates the order and marks it paid", async () => {
    vi.stubEnv("VERCEL_ENV", "");
    orders.createPendingOrder.mockResolvedValue({
      total: 1900,
      currency: "CHF", id: "o1", status: "PENDING", createdAt: new Date(), items: [], shipping: 0 });
    await expect(placeOrder("demo", "de", {}, form())).rejects.toThrow("redirect /s/demo/de/order/o1");
    expect(orders.createPendingOrder).toHaveBeenCalledOnce();
    expect(orders.markOrderPaid).toHaveBeenCalledWith("o1", "test", "test_o1");
  });
});

describe("placeOrder with Stripe", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_example");
    orders.createPendingOrder.mockReset();
    orders.cancelPendingOrder.mockReset();
    orders.createCheckoutSession.mockReset();
    orders.clearCart.mockReset();
    orders.orderUpdate.mockReset();
    orders.orderUpdate.mockResolvedValue({ count: 1 });
    orders.expireSession.mockReset();
    orders.createCheckoutSession.mockResolvedValue({
      id: "cs_test_123",
      url: "https://checkout.stripe.com/test",
      mode: "payment",
      metadata: { orderId: "o1", store: "demo" },
      amount_total: 1900,
      currency: "chf",
      status: "open",
      payment_status: "unpaid",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
    orders.createPendingOrder.mockResolvedValue({
      total: 1900,
      currency: "CHF",
      id: "o1", status: "PENDING", createdAt: new Date(),
      items: [],
      shipping: 0,
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    { mode: "subscription" },
    { metadata: { orderId: "foreign", store: "demo" } },
    { metadata: { orderId: "o1", store: "foreign" } },
    { amount_total: 1901 },
    { currency: "eur" },
    { status: "expired" },
    { payment_status: "paid" },
    { expires_at: 0 },
    { url: "https://example.com/payment" },
    { url: "http://checkout.stripe.com/test" },
    { url: "https://checkout.stripe.com:8443/test" },
  ])("rejects an incompatible initial session %j", async patch => {
    orders.createCheckoutSession.mockResolvedValue({
      id: "cs_test_123",
      url: "https://checkout.stripe.com/test",
      mode: "payment",
      metadata: { orderId: "o1", store: "demo" },
      amount_total: 1900,
      currency: "chf",
      status: "open",
      payment_status: "unpaid",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      ...patch,
    });

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.orderUpdate).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
  });

  it("preserves the reservation when Stripe creation fails", async () => {
    const failure = new Error("Stripe unavailable");

    orders.createCheckoutSession.mockRejectedValue(failure);

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.createPendingOrder).toHaveBeenCalledOnce();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.expireSession).not.toHaveBeenCalled();
    expect(orders.orderUpdate).not.toHaveBeenCalled();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
  });
});

describe("Stripe payment reference persistence", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_example");
    orders.createPendingOrder.mockReset();
    orders.cancelPendingOrder.mockReset();
    orders.createCheckoutSession.mockReset();
    orders.orderUpdate.mockReset();
    orders.orderUpdate.mockResolvedValue({ count: 1 });
    orders.expireSession.mockReset();
    orders.clearCart.mockReset();

    orders.createPendingOrder.mockResolvedValue({
      total: 1900,
      currency: "CHF",
      id: "o1", status: "PENDING", createdAt: new Date(),
      items: [],
      shipping: 0,
    });
    orders.createCheckoutSession.mockResolvedValue({
      id: "cs_test_123",
      url: "https://checkout.stripe.com/test",
      mode: "payment",
      metadata: { orderId: "o1", store: "demo" },
      amount_total: 1900,
      currency: "chf",
      status: "open",
      payment_status: "unpaid",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("saves the payment reference before redirecting", async () => {
    await expect(placeOrder("demo", "de", {}, form()))
      .rejects.toThrow("redirect https://checkout.stripe.com/test");

    expect(orders.orderUpdate).toHaveBeenCalledWith({
      where: {
        id: "o1",
        storeId: "s1",
        status: "PENDING",
        paymentProvider: null,
        paymentRef: null,
      },
      data: {
        paymentProvider: "stripe",
        paymentRef: "cs_test_123",
      },
    });
    expect(orders.clearCart).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
  });

  it("preserves the cart when payment attachment loses the race", async () => {
    orders.orderUpdate.mockResolvedValue({ count: 0 });

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow(/redirect .*order\/o1/);

    expect(orders.orderUpdate).toHaveBeenCalledOnce();
    expect(orders.clearCart).not.toHaveBeenCalled();
    expect(orders.expireSession).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
  });

  it.each([0, 10, 29])(
    "blocks payment creation with %i minutes remaining",
    async (minutes) => {
      const order = {
        id: "o1",
        status: "PENDING",
        paymentProvider: null,
        paymentRef: null,
        createdAt: new Date(),
        paymentExpiresAt: new Date(
          Date.now() + minutes * 60_000,
        ),
        shipping: 900,
        items: [],
      };

      orders.createPendingOrder.mockResolvedValue(order);

      await expect(
        placeOrder("demo", "de", {}, form()),
      ).rejects.toThrow(/redirect .*order[/]o1/);

      expect(orders.createCheckoutSession)
        .not.toHaveBeenCalled();
      expect(orders.orderUpdate)
        .not.toHaveBeenCalled();
      expect(orders.clearCart)
        .not.toHaveBeenCalled();
      expect(orders.cancelPendingOrder)
        .not.toHaveBeenCalled();
    },
  );

  it("preserves the original expiration on payment retry", async () => {
    const expiresAt =
      Math.floor(Date.now() / 1000) + 3600;

    orders.createPendingOrder.mockResolvedValue({
      total: 1900,
      currency: "CHF",
      id: "o1",
      status: "PENDING",
      paymentProvider: null,
      paymentRef: null,
      createdAt: new Date(),
      paymentExpiresAt: new Date(expiresAt * 1000),
      shipping: 900,
      items: [],
    });

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow("redirect");

    expect(orders.createCheckoutSession)
      .toHaveBeenCalledWith(
        expect.objectContaining({ expiresAt }),
      );
  });

  it("preserves the Stripe session on database failure", async () => {
    const failure = new Error("Neon unavailable");

    orders.orderUpdate.mockRejectedValue(failure);

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.createCheckoutSession).toHaveBeenCalledOnce();
    expect(orders.orderUpdate).toHaveBeenCalledOnce();
    expect(orders.expireSession).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
  });

  it("does not attempt expiration after persistence failure", async () => {
    const failure = new Error("Neon unavailable");

    orders.orderUpdate.mockRejectedValue(failure);
    orders.expireSession.mockRejectedValue(
      new Error("Stripe unavailable"),
    );

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.expireSession).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
  });

  it.each([
    { id: "", url: "https://checkout.stripe.com/test" },
    { id: "cs_test_123", url: null },
    { id: "cs_test_123", url: "" },
  ])("rejects incomplete payment session %j", async session => {
    orders.createCheckoutSession.mockResolvedValue(session);

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.orderUpdate).not.toHaveBeenCalled();
    expect(orders.expireSession).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
  });
});


describe("placeOrder delivery protection", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("VERCEL_ENV", "");
    orders.createPendingOrder.mockReset();
    orders.markOrderPaid.mockReset();
    orders.createCheckoutSession.mockReset();
    orders.clearCart.mockReset();
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each(["IT", "DE", "FR", "UA", "RU", "BY", "US", "ZZ", ""])(
    "rejects unsupported delivery to %s",
    async (country) => {
      const data = form();
      data.set("country", country);

      await expect(
        placeOrder("demo", "de", {}, data),
      ).resolves.toEqual({
        fieldErrors: { country: "country" },
      });

      expect(orders.createPendingOrder).not.toHaveBeenCalled();
      expect(orders.markOrderPaid).not.toHaveBeenCalled();
      expect(orders.createCheckoutSession).not.toHaveBeenCalled();
      expect(orders.clearCart).not.toHaveBeenCalled();
    },
  );

  it("returns a field error when the service rejects delivery", async () => {
    const { DeliveryUnavailableError } = await import("@/lib/orders");

    orders.createPendingOrder.mockRejectedValue(
      new DeliveryUnavailableError("Delivery unavailable"),
    );

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).resolves.toEqual({
      fieldErrors: { country: "country" },
    });

    expect(orders.createPendingOrder).toHaveBeenCalledOnce();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
    expect(orders.createCheckoutSession).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
  });
});


describe("placeOrder checkout data contract", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("VERCEL_ENV", "");

    orders.createPendingOrder.mockReset();
    orders.markOrderPaid.mockReset();
    orders.createCheckoutSession.mockReset();
    orders.clearCart.mockReset();

    orders.createPendingOrder.mockResolvedValue({
      total: 1900,
      currency: "CHF",
      id: "o1", status: "PENDING", createdAt: new Date(),
      items: [],
      shipping: 0,
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["079 123 45 67", "+41791234567"],
    ["+39 312 345 6789", "+393123456789"],
    ["+380 67 123 4567", "+380671234567"],
    ["+7 701 123 4567", "+77011234567"],
  ])("passes normalized phone %s to the order service", async (phone, expected) => {
    const data = form();
    data.set("phone", phone);

    await expect(
      placeOrder("demo", "de", {}, data),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.createPendingOrder)
      .toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          address: expect.objectContaining({
            phone: expected,
            country: "CH",
          }),
        }),
      );
  });

  it.each([
    "+++",
    "+41123",
    "+7 912 345 6789",
    "+375 29 123 4567",
  ])("blocks invalid or unsupported phone %s", async (phone) => {
    const data = form();
    data.set("phone", phone);

    await expect(
      placeOrder("demo", "de", {}, data),
    ).resolves.toEqual({
      fieldErrors: { phone: "phone" },
    });

    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
    expect(orders.createCheckoutSession).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
  });

  it("passes salutation and additional address details", async () => {
    const data = form();

    data.set("salutation", "ms");
    data.set("addressDetails", "  Apartment 12  ");
    data.set("phone", "+41791234567");

    await expect(
      placeOrder("demo", "de", {}, data),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.createPendingOrder)
      .toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          address: expect.objectContaining({
            salutation: "ms",
            addressDetails: "Apartment 12",
            phone: "+41791234567",
          }),
        }),
      );
  });

  it("accepts checkout without optional personal details", async () => {
    const data = form();

    await expect(
      placeOrder("demo", "de", {}, data),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.createPendingOrder).toHaveBeenCalledOnce();

    const input = orders.createPendingOrder.mock.calls[0][0];

    expect(input.address.phone ?? "").toBe("");
    expect(input.address.salutation ?? "").toBe("");
    expect(input.address.addressDetails ?? "").toBe("");
  });
});


describe("placeOrder direct request protection", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    orders.orderUpdate.mockResolvedValue({ count: 1 });
    vi.stubEnv("VERCEL_ENV", "");
  });

  afterEach(() => vi.unstubAllEnvs());

  const cases = [
    ["email", "", "required"],
    ["email", "invalid-email", "email"],
    ["email", "a".repeat(201), "tooLong"],
    ["name", "", "required"],
    ["name", "123456", "invalid"],
    ["name", "A".repeat(121), "tooLong"],
    ["name", "Anna\nMuster", "invalid"],
    ["street", "", "required"],
    ["street", "!!!", "invalid"],
    ["street", "A".repeat(201), "tooLong"],
    ["zip", "", "required"],
    ["zip", "22100", "zip"],
    ["zip", "69A0", "zip"],
    ["city", "", "required"],
    ["city", "12345", "invalid"],
    ["city", "A".repeat(101), "tooLong"],
    ["country", "IT", "country"],
    ["country", "ZZ", "country"],
    ["phone", "+41123", "phone"],
    ["phone", "+12025550123", "phone"],
    ["phone", "+41" + "9".repeat(40), "tooLong"],
    ["salutation", "unknown", "invalid"],
    ["addressDetails", "A".repeat(121), "tooLong"],
    ["addressDetails", "Floor\nTwo", "invalid"],
  ] as const;

  function expectNoOrderSideEffects() {
    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
    expect(orders.createCheckoutSession).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.orderUpdate).not.toHaveBeenCalled();
    expect(orders.expireSession).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
  }

  for (const mode of ["test", "stripe"] as const) {
    describe(mode, () => {
      beforeEach(() => {
        vi.stubEnv(
          "STRIPE_SECRET_KEY",
          mode === "stripe" ? "sk_test_example" : "",
        );
      });

      it.each(cases)(
        "rejects invalid %s: %s",
        async (field, value, expected) => {
          const data = form();
          data.set(field, value);

          await expect(
            placeOrder("demo", "de", {}, data),
          ).resolves.toEqual({
            fieldErrors: {
              [field]: expected,
            },
          });

          expectNoOrderSideEffects();
        },
      );

      it.each([
        "email",
        "name",
        "street",
        "zip",
        "city",
        "country",
      ])("rejects missing required field %s", async (field) => {
        const data = form();
        data.delete(field);

        await expect(
          placeOrder("demo", "de", {}, data),
        ).resolves.toEqual({
          fieldErrors: {
            [field]: field === "country" ? "country" : "required",
          },
        });

        expectNoOrderSideEffects();
      });

      it("rejects multiple invalid fields together", async () => {
        const data = form();

        data.set("email", "invalid");
        data.set("name", "12345");
        data.set("zip", "22100");
        data.set("country", "IT");

        await expect(
          placeOrder("demo", "de", {}, data),
        ).resolves.toEqual({
          fieldErrors: {
            email: "email",
            name: "invalid",
            zip: "zip",
            country: "country",
          },
        });

        expectNoOrderSideEffects();
      });
    });
  }
});


describe("placeOrder service error handling", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    orders.orderUpdate.mockResolvedValue({ count: 1 });
    vi.stubEnv("VERCEL_ENV", "");
  });

  afterEach(() => vi.unstubAllEnvs());

  function expectNoPaymentSideEffects() {
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
    expect(orders.createCheckoutSession).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.orderUpdate).not.toHaveBeenCalled();
    expect(orders.expireSession).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
  }

  for (const mode of ["test", "stripe"] as const) {
    describe(mode, () => {
      beforeEach(() => {
        vi.stubEnv(
          "STRIPE_SECRET_KEY",
          mode === "stripe" ? "sk_test_example" : "",
        );
      });

      it("returns service validation errors to checkout fields", async () => {
        const { OrderValidationError } = await import("@/lib/orders");

        orders.createPendingOrder.mockRejectedValue(
          new OrderValidationError({
            email: "email",
            zip: "zip",
            phone: "phone",
          }),
        );

        await expect(
          placeOrder("demo", "de", {}, form()),
        ).resolves.toEqual({
          fieldErrors: {
            email: "email",
            zip: "zip",
            phone: "phone",
          },
        });

        expect(orders.createPendingOrder).toHaveBeenCalledOnce();
        expectNoPaymentSideEffects();
      });

      it("does not hide unexpected service failures", async () => {
        const failure = new Error("Unexpected service failure");

        orders.createPendingOrder.mockRejectedValue(failure);

        await expect(
          placeOrder("demo", "de", {}, form()),
        ).rejects.toBe(failure);

        expect(orders.createPendingOrder).toHaveBeenCalledOnce();
        expectNoPaymentSideEffects();
      });
    });
  }
});


describe("placeOrder FormData boundary protection", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    orders.orderUpdate.mockResolvedValue({ count: 1 });
    vi.stubEnv("VERCEL_ENV", "");
  });

  afterEach(() => vi.unstubAllEnvs());

  const fields = [
    ["email", "customer@example.com", "other@example.com"],
    ["name", "Anna Muster", "Maria Rossi"],
    ["street", "Via Test 10", "Via Test 20"],
    ["zip", "6900", "8001"],
    ["city", "Lugano", "Zürich"],
    ["country", "CH", "LI"],
    ["phone", "+41791234567", "+41791234568"],
    ["salutation", "mr", "ms"],
    ["addressDetails", "Apartment 12", "Apartment 15"],
  ] as const;

  function expectNoOrderSideEffects() {
    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
    expect(orders.createCheckoutSession).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.orderUpdate).not.toHaveBeenCalled();
    expect(orders.expireSession).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
  }

  for (const mode of ["test", "stripe"] as const) {
    describe(mode, () => {
      beforeEach(() => {
        vi.stubEnv(
          "STRIPE_SECRET_KEY",
          mode === "stripe" ? "sk_test_example" : "",
        );

        orders.createPendingOrder.mockRejectedValue(
          new Error("Unexpected order service invocation"),
        );
      });

      it.each(fields)(
        "rejects identical duplicate field %s",
        async (field, value) => {
          const data = form();

          data.set(field, value);
          data.append(field, value);

          await expect(
            placeOrder("demo", "de", {}, data),
          ).resolves.toEqual({
            fieldErrors: {
              [field]: "invalid",
            },
          });

          expectNoOrderSideEffects();
        },
      );

      it.each(fields)(
        "rejects conflicting duplicate field %s",
        async (field, first, second) => {
          const data = form();

          data.set(field, first);
          data.append(field, second);

          await expect(
            placeOrder("demo", "de", {}, data),
          ).resolves.toEqual({
            fieldErrors: {
              [field]: "invalid",
            },
          });

          expectNoOrderSideEffects();
        },
      );

      it.each(fields)(
        "rejects a file instead of text in %s",
        async (field) => {
          const data = form();

          data.set(
            field,
            new Blob(["test content"], {
              type: "text/plain",
            }),
            "test.txt",
          );

          const result = await placeOrder(
            "demo",
            "de",
            {},
            data,
          );

          expect(result.fieldErrors?.[field]).toEqual(
            expect.any(String),
          );

          expectNoOrderSideEffects();
        },
      );

      it("ignores unrelated Next.js action metadata", async () => {
        const data = form();

        data.append("$ACTION_ID_test", "");
        data.append("$ACTION_KEY", "test-action");
        data.append("unknownField", "ignored");

        await expect(
          placeOrder("demo", "de", {}, data),
        ).rejects.toThrow(
          "Unexpected order service invocation",
        );

        expect(orders.createPendingOrder).toHaveBeenCalledOnce();

        const request =
          orders.createPendingOrder.mock.calls[0][0];

        expect(request.address).not.toHaveProperty(
          "$ACTION_ID_test",
        );

        expect(request.address).not.toHaveProperty(
          "$ACTION_KEY",
        );

        expect(request.address).not.toHaveProperty(
          "unknownField",
        );

        expect(orders.markOrderPaid).not.toHaveBeenCalled();
        expect(orders.createCheckoutSession).not.toHaveBeenCalled();
        expect(orders.clearCart).not.toHaveBeenCalled();
      });
    });
  }
});


describe("placeOrder empty cart service handling", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    orders.orderUpdate.mockResolvedValue({ count: 1 });
    vi.stubEnv("VERCEL_ENV", "");
  });

  afterEach(() => vi.unstubAllEnvs());

  for (const mode of ["test", "stripe"] as const) {
    it(`redirects to cart on EmptyCartError in ${mode} mode`, async () => {
      vi.stubEnv(
        "STRIPE_SECRET_KEY",
        mode === "stripe" ? "sk_test_example" : "",
      );

      const { EmptyCartError } = await import("@/lib/orders");

      orders.createPendingOrder.mockRejectedValue(
        new EmptyCartError(),
      );

      await expect(
        placeOrder("demo", "de", {}, form()),
      ).rejects.toThrow("/s/demo/de/cart");

      expect(orders.createPendingOrder).toHaveBeenCalledOnce();
      expect(orders.markOrderPaid).not.toHaveBeenCalled();
      expect(orders.createCheckoutSession).not.toHaveBeenCalled();
      expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
      expect(orders.orderUpdate).not.toHaveBeenCalled();
      expect(orders.expireSession).not.toHaveBeenCalled();
      expect(orders.clearCart).not.toHaveBeenCalled();
    });
  }
});


describe("placeOrder side effect contract", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    orders.orderUpdate.mockResolvedValue({ count: 1 });

    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("STRIPE_SECRET_KEY", "");

    orders.createPendingOrder.mockResolvedValue({
      id: "o1", status: "PENDING", createdAt: new Date(),
      email: "customer@example.com",
      locale: "de",
      currency: "CHF",
      subtotal: 1000,
      total: 1000,
      shipping: 0,
      items: [{
        title: "Test product",
        options: {},
        unitPrice: 1000,
        quantity: 1,
      }],
    });

    orders.markOrderPaid.mockResolvedValue({
      count: 1,
    });

    orders.createCheckoutSession.mockResolvedValue({
      id: "cs_test_123",
      url: "https://checkout.stripe.com/test",
      mode: "payment",
      metadata: { orderId: "o1", store: "demo" },
      amount_total: 1000,
      currency: "chf",
      status: "open",
      payment_status: "unpaid",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("creates, marks paid and preserves cart until completion in test mode", async () => {
    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.createPendingOrder).toHaveBeenCalledOnce();

    expect(orders.markOrderPaid)
      .toHaveBeenCalledExactlyOnceWith(
        "o1", "test", "test_o1",
      );

    expect(orders.clearCart).not.toHaveBeenCalled();

    expect(
      orders.createPendingOrder.mock.invocationCallOrder[0],
    ).toBeLessThan(
      orders.markOrderPaid.mock.invocationCallOrder[0],
    );

    expect(orders.createCheckoutSession).not.toHaveBeenCalled();
    expect(orders.orderUpdate).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.expireSession).not.toHaveBeenCalled();
  });

  it("creates, starts payment, saves reference and preserves cart in Stripe mode", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_example");

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow(
      "redirect https://checkout.stripe.com/test",
    );

    expect(orders.createPendingOrder).toHaveBeenCalledOnce();
    expect(orders.createCheckoutSession).toHaveBeenCalledOnce();
    expect(orders.orderUpdate).toHaveBeenCalledOnce();

    expect(orders.clearCart).not.toHaveBeenCalled();

    const sequence = [
      orders.createPendingOrder.mock.invocationCallOrder[0],
      orders.createCheckoutSession.mock.invocationCallOrder[0],
      orders.orderUpdate.mock.invocationCallOrder[0],
    ];

    expect(sequence).toEqual(
      [...sequence].sort((a, b) => a - b),
    );

    expect(orders.markOrderPaid).not.toHaveBeenCalled();
    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.expireSession).not.toHaveBeenCalled();
  });

  it("preserves the cart when test payment confirmation fails", async () => {
    const failure = new Error("Test payment confirmation failed");

    orders.markOrderPaid.mockRejectedValue(failure);

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toBe(failure);

    expect(orders.createPendingOrder).toHaveBeenCalledOnce();
    expect(orders.markOrderPaid).toHaveBeenCalledOnce();
    expect(orders.clearCart).not.toHaveBeenCalled();
    expect(orders.createCheckoutSession).not.toHaveBeenCalled();
    expect(orders.orderUpdate).not.toHaveBeenCalled();
    expect(orders.expireSession).not.toHaveBeenCalled();
  });

  for (const mode of ["test", "stripe"] as const) {
    it(`preserves cart on insufficient stock in ${mode} mode`, async () => {
      vi.stubEnv(
        "STRIPE_SECRET_KEY",
        mode === "stripe" ? "sk_test_example" : "",
      );

      const { OutOfStockError } = await import("@/lib/orders");

      orders.createPendingOrder.mockRejectedValue(
        new OutOfStockError("TEST-001"),
      );

      await expect(
        placeOrder("demo", "de", {}, form()),
      ).rejects.toThrow(
        "redirect /s/demo/de/cart?error=stock",
      );

      expect(orders.createPendingOrder).toHaveBeenCalledOnce();
      expect(orders.markOrderPaid).not.toHaveBeenCalled();
      expect(orders.createCheckoutSession).not.toHaveBeenCalled();
      expect(orders.orderUpdate).not.toHaveBeenCalled();
      expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
      expect(orders.expireSession).not.toHaveBeenCalled();
      expect(orders.clearCart).not.toHaveBeenCalled();
    });
  }

  it("redirects to the existing order without cancellation on payment failure", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_example");

    const paymentError = new Error("Stripe unavailable");

    orders.createCheckoutSession.mockRejectedValue(paymentError);
    orders.cancelPendingOrder.mockRejectedValue(
      new Error("Cancellation unavailable"),
    );

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.cancelPendingOrder).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
    expect(orders.orderUpdate).not.toHaveBeenCalled();
    expect(orders.expireSession).not.toHaveBeenCalled();
  });
});

describe("Checkout order access integration", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    orders.orderUpdate.mockResolvedValue({ count: 1 });
    vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(64));
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("VERCEL_ENV", "");

    orders.createPendingOrder.mockResolvedValue({
      total: 1900,
      currency: "CHF",
      id: "o1", status: "PENDING", createdAt: new Date(),
      items: [],
      shipping: 0,
    });

    orders.markOrderPaid.mockResolvedValue({ count: 1 });
  });

  it("issues a valid store-scoped order access cookie", async () => {
    const {
      orderAccessCookieName,
      verifyOrderAccessToken,
    } = await import("@/lib/order-access");

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow("redirect /s/demo/de/order/o1");

    expect(orders.setCookie).toHaveBeenCalledOnce();

    const [name, token, options] =
      orders.setCookie.mock.calls[0];

    expect(name).toBe(orderAccessCookieName("s1", "o1"));
    expect(verifyOrderAccessToken(token, "s1", "o1"))
      .toBe(true);
    expect(verifyOrderAccessToken(token, "s2", "o1"))
      .toBe(false);
    expect(verifyOrderAccessToken(token, "s1", "o2"))
      .toBe(false);

    expect(options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
  });

  it("rejects missing signing configuration before creating an order", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");

    await expect(
      placeOrder("demo", "de", {}, form()),
    ).rejects.toThrow("ORDER_ACCESS_SECRET_NOT_CONFIGURED");

    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
    expect(orders.setCookie).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
  });

  it("does not issue access for invalid checkout data", async () => {
    const data = form();
    data.set("email", "invalid");

    await expect(
      placeOrder("demo", "de", {}, data),
    ).resolves.toEqual({
      fieldErrors: { email: "email" },
    });

    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expect(orders.setCookie).not.toHaveBeenCalled();
  });
});


describe("Checkout identity integration", () => {
  const owner = "integration-checkout-owner";
  const secret = "a".repeat(64);

  beforeEach(() => {
    vi.resetAllMocks();
    orders.orderUpdate.mockResolvedValue({ count: 1 });
    vi.stubEnv("BETTER_AUTH_SECRET", secret);
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_example");

    orders.createPendingOrder.mockResolvedValue({
      total: 1900,
      currency: "CHF",
      id: "o1",
      status: "PENDING",
      createdAt: new Date(),
      items: [],
      shipping: 0,
    });

    orders.createCheckoutSession.mockResolvedValue({
      id: "cs_test_123",
      url: "https://checkout.stripe.com/test",
      mode: "payment",
      metadata: { orderId: "o1", store: "demo" },
      amount_total: 1900,
      currency: "chf",
      status: "open",
      payment_status: "unpaid",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    });
  });

  function identity(storeId = "s1") {
    return createCartIdentity(storeId, secret);
  }

  function submit(
    token: string,
    data = form(),
    cookie: string | null = token,
  ) {
    browserIdentity.token = cookie ?? undefined;

    return placeOrderWithIdentity(
      "demo", "de", token, {}, data,
    );
  }

  function checkout(index = 0) {
    return orders.createPendingOrder.mock.calls[index][0].checkout;
  }

  it("rejects a valid token from another browser attempt", async () => {
    const submitted = identity();
    const current = identity();

    await expect(
      submit(submitted, form(), current),
    ).rejects.toThrow("INVALID_CHECKOUT_IDENTITY");

    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expectNoPayment();
  });

  it("rejects submission without a browser cookie", async () => {
    await expect(
      submit(identity(), form(), null),
    ).rejects.toThrow("INVALID_CHECKOUT_IDENTITY");

    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expectNoPayment();
  });

  function expectNoPayment() {
    expect(orders.createCheckoutSession).not.toHaveBeenCalled();
    expect(orders.markOrderPaid).not.toHaveBeenCalled();
    expect(orders.orderUpdate).not.toHaveBeenCalled();
    expect(orders.clearCart).not.toHaveBeenCalled();
  }

  it("passes the verified key and fingerprint to the service", async () => {
    const token = identity();

    await expect(submit(token))
      .rejects.toThrow("redirect https://checkout.stripe.com/test");

    expect(checkout().key).toBe(token.split(".")[0]);
    expect(checkout().fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(checkout().paymentOrigin).toBe("http://localhost:3000");
  });

  it("preserves identity across repeated submissions", async () => {
    const token = identity();

    await expect(submit(token)).rejects.toThrow("redirect");
    await expect(submit(token)).rejects.toThrow("redirect");

    expect(checkout(0)).toEqual(checkout(1));
  });

  it("detects changed contact data under the same key", async () => {
    const token = identity();
    const changed = form();

    changed.set("email", "other@example.com");

    await expect(submit(token)).rejects.toThrow("redirect");
    await expect(submit(token, changed)).rejects.toThrow("redirect");

    expect(checkout(0).key).toBe(checkout(1).key);
    expect(checkout(0).fingerprint)
      .not.toBe(checkout(1).fingerprint);
  });

  it("uses different keys for independent attempts", async () => {
    await expect(submit(identity())).rejects.toThrow("redirect");
    await expect(submit(identity())).rejects.toThrow("redirect");

    expect(checkout(0).key).not.toBe(checkout(1).key);
  });

  it("rejects a token issued for another store", async () => {
    await expect(submit(identity("other-store")))
      .rejects.toThrow("INVALID_CHECKOUT_IDENTITY");

    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expectNoPayment();
  });

  it("rejects a token issued for another owner", async () => {
    const token = createCheckoutIdentity(
      "s1", "other-owner", secret,
    );

    await expect(submit(token))
      .rejects.toThrow("INVALID_CHECKOUT_IDENTITY");

    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expectNoPayment();
  });

  it("rejects an expired token", async () => {
    const token = createCheckoutIdentity(
      "s1",
      owner,
      secret,
      Math.floor(Date.now() / 1000) - 86401,
    );

    await expect(submit(token))
      .rejects.toThrow("INVALID_CHECKOUT_IDENTITY");

    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expectNoPayment();
  });

  it("rejects an invalid token", async () => {
    await expect(submit("invalid-token"))
      .rejects.toThrow("INVALID_CHECKOUT_IDENTITY");

    expect(orders.createPendingOrder).not.toHaveBeenCalled();
    expectNoPayment();
  });

  it.each([
    "PAID",
    "FULFILLED",
    "CANCELLED",
    "REFUNDED",
  ])("does not restart payment for %s", async status => {
    orders.createPendingOrder.mockResolvedValue({
      total: 1900,
      currency: "CHF",
      id: "o1",
      status,
      items: [],
      shipping: 0,
    });

    await expect(submit(identity()))
      .rejects.toThrow("redirect /s/demo/de/order/o1");

    expectNoPayment();
  });
});
