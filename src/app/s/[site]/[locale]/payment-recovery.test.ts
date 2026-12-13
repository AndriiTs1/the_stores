import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  createOrderAccessToken,
  orderAccessCookieName,
} from "@/lib/order-access";

const mocks = vi.hoisted(() => ({
  getCookie: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  createSession: vi.fn(),
  retrieveSession: vi.fn(),
  createOrder: vi.fn(),
  clearCart: vi.fn(),
  cancelOrder: vi.fn(),
  markPaid: vi.fn(),
  stripeAvailable: true,
}));

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ host: "localhost:3000" }),
  cookies: async () => ({
    get: mocks.getCookie,
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

vi.mock("@/lib/db", () => ({
  db: {
    order: {
      findFirst: mocks.findFirst,
      updateMany: mocks.updateMany,
    },
  },
}));

vi.mock("@/lib/tenant", () => ({
  getBase: async () => "/s/demo",
  getStoreAndLocale: async () => ({
    store: {
      id: "s1",
      slug: "demo",
      currency: "CHF",
    },
    locale: "de",
  }),
}));

vi.mock("@/lib/payments", () => ({
  checkoutMode: () => "stripe",
  createCheckoutSession: mocks.createSession,
  getStripe: () =>
    mocks.stripeAvailable
      ? {
          checkout: {
            sessions: {
              retrieve: mocks.retrieveSession,
            },
          },
        }
      : null,
}));

vi.mock("@/lib/orders", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/orders")>()),
  createPendingOrder: mocks.createOrder,
  cancelPendingOrder: mocks.cancelOrder,
  markOrderPaid: mocks.markPaid,
}));

vi.mock("@/lib/inventory", () => ({
  inventoryInclude: {},
  onlineStock: () => 0,
}));

vi.mock("@/lib/cart", () => ({
  clearCart: mocks.clearCart,
  readCart: vi.fn(),
  writeCart: vi.fn(),
  getCartLines: vi.fn(),
}));

import {
  resumeOrderPayment,
  resumeOrderPaymentWithFeedback,
} from "./actions";

const secret = "a".repeat(64);
const orderUrl = "/s/demo/de/order/o1";
const stripeUrl = "https://checkout.stripe.com/test";

function order() {
  return {
    id: "o1",
    storeId: "s1",
    status: "PENDING",
    paymentProvider: null as string | null,
    paymentRef: null as string | null,
    checkoutKey: "checkout-1",
    checkoutFingerprint: "fingerprint-1",
    paymentOrigin: "http://localhost:3000",
    paymentExpiresAt: new Date(Date.now() + 3600000),
    locale: "de",
    email: "test@example.com",
    currency: "CHF",
    shipping: 900,
    total: 1900,
    items: [{
      title: "Test product",
      options: { size: "M" },
      unitPrice: 1000,
      quantity: 1,
    }],
  };
}

function session() {
  return {
    id: "cs_test_123",
    mode: "payment",
    metadata: {
      orderId: "o1",
      store: "demo",
    },
    amount_total: 1900,
    currency: "chf",
    status: "open",
    payment_status: "unpaid",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    url: stripeUrl,
  };
}

function resume() {
  return resumeOrderPayment("demo", "de", "o1");
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("BETTER_AUTH_SECRET", secret);
  vi.stubEnv("ROOT_DOMAIN", "localhost:3000");
  vi.stubEnv("VERCEL_ENV", "");

  mocks.stripeAvailable = true;

  mocks.getCookie.mockImplementation((name: string) =>
    name === orderAccessCookieName("s1", "o1")
      ? {
          value: createOrderAccessToken(
            "s1", "o1", secret,
          ),
        }
      : undefined,
  );

  mocks.findFirst.mockResolvedValue(order());
  mocks.createSession.mockResolvedValue(session());
  mocks.retrieveSession.mockResolvedValue(session());
  mocks.updateMany.mockResolvedValue({ count: 1 });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Payment recovery", () => {
  it("rejects missing order authorization", async () => {
    mocks.getCookie.mockReturnValue(undefined);

    await expect(resume())
      .rejects.toThrow("ORDER_ACCESS_DENIED");

    expect(mocks.findFirst).not.toHaveBeenCalled();
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("rejects authorization for another order", async () => {
    mocks.getCookie.mockReturnValue({
      value: createOrderAccessToken(
        "s1", "another-order", secret,
      ),
    });

    await expect(resume())
      .rejects.toThrow("ORDER_ACCESS_DENIED");

    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("rejects authorization for another store", async () => {
    mocks.getCookie.mockReturnValue({
      value: createOrderAccessToken(
        "s2", "o1", secret,
      ),
    });

    await expect(resume())
      .rejects.toThrow("ORDER_ACCESS_DENIED");

    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("scopes the order lookup to the current store", async () => {
    mocks.findFirst.mockResolvedValue(null);

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { id: "o1", storeId: "s1" },
      include: { items: true },
    });

    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("recovers the existing order using its snapshot", async () => {
    const saved = order();
    mocks.findFirst.mockResolvedValue(saved);

    await expect(resume())
      .rejects.toThrow(`redirect ${stripeUrl}`);

    expect(mocks.createSession).toHaveBeenCalledExactlyOnceWith({
      orderId: "o1",
      storeSlug: "demo",
      email: saved.email,
      locale: saved.locale,
      currency: saved.currency,
      shipping: saved.shipping,
      expiresAt: Math.floor(
        saved.paymentExpiresAt.getTime() / 1000,
      ),
      items: saved.items,
      successUrl: `http://localhost:3000${orderUrl}`,
      cancelUrl:
        "http://localhost:3000/s/demo/de/checkout/cancel?order=o1",
    });

    expect(mocks.updateMany).toHaveBeenCalledWith({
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

    expect(mocks.retrieveSession)
      .toHaveBeenCalledWith("cs_test_123");

    expect(mocks.createOrder).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
    expect(mocks.cancelOrder).not.toHaveBeenCalled();
    expect(mocks.markPaid).not.toHaveBeenCalled();
  });

  it("reuses the attached session on the next attempt", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order(),
      paymentProvider: "stripe",
      paymentRef: "cs_test_123",
    });

    await expect(resume())
      .rejects.toThrow(`redirect ${stripeUrl}`);

    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.retrieveSession)
      .toHaveBeenCalledWith("cs_test_123");
  });

  it.each([
    "PAID",
    "FULFILLED",
    "CANCELLED",
    "REFUNDED",
  ])("does not restart a %s order", async status => {
    mocks.findFirst.mockResolvedValue({
      ...order(), status,
    });

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.retrieveSession).not.toHaveBeenCalled();
  });

  it.each([0, 10, 29])(
    "rejects creation with %i minutes remaining",
    async minutes => {
      mocks.findFirst.mockResolvedValue({
        ...order(),
        paymentExpiresAt: new Date(
          Date.now() + minutes * 60000,
        ),
      });

      await expect(resume())
        .rejects.toThrow(`redirect ${orderUrl}`);

      expect(mocks.createSession).not.toHaveBeenCalled();
    },
  );

  it("rejects a different payment origin", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order(),
      paymentOrigin: "https://other.example.com",
    });

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("rejects a different original locale", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order(), locale: "it",
    });

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it("does not recover without Stripe configuration", async () => {
    mocks.stripeAvailable = false;

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it.each([
    { amount_total: 1901 },
    { currency: "eur" },
    { metadata: { orderId: "another-order", store: "demo" } },
    { metadata: { orderId: "o1", store: "another-store" } },
    { mode: "subscription" },
  ])("rejects incompatible recovered session %j", async change => {
    mocks.createSession.mockResolvedValue({
      ...session(), ...change,
    });

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.retrieveSession).not.toHaveBeenCalled();
  });

  it("preserves the order after a Stripe failure", async () => {
    mocks.createSession.mockRejectedValue(
      new Error("Stripe unavailable"),
    );

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.cancelOrder).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
  });

  it("preserves the order after persistence failure", async () => {
    mocks.updateMany.mockRejectedValue(
      new Error("Database unavailable"),
    );

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.cancelOrder).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
    expect(mocks.retrieveSession).not.toHaveBeenCalled();
  });

  it("does not redirect to Stripe after losing attachment race", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.retrieveSession).not.toHaveBeenCalled();
    expect(mocks.createOrder).not.toHaveBeenCalled();
    expect(mocks.cancelOrder).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
  });
});


describe("Attached payment session protection", () => {
  beforeEach(() => {
    mocks.findFirst.mockResolvedValue({
      ...order(),
      paymentProvider: "stripe",
      paymentRef: "cs_test_123",
    });
  });

  it("preserves the order when Stripe retrieval fails", async () => {
    mocks.retrieveSession.mockRejectedValue(
      new Error("Stripe unavailable"),
    );

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.cancelOrder).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
    expect(mocks.markPaid).not.toHaveBeenCalled();
  });

  it.each([
    { id: "cs_other" },
    { amount_total: 1901 },
    { currency: "eur" },
    { mode: "subscription" },
  ])("rejects an incompatible attached session %j", async change => {
    mocks.retrieveSession.mockResolvedValue({
      ...session(), ...change,
    });

    await expect(resume())
      .rejects.toThrow("PAYMENT_SESSION_MISMATCH");

    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    { status: "expired" },
    { status: "complete" },
    { payment_status: "paid" },
    { expires_at: 1 },
    { url: null },
  ])("does not resume an unavailable session %j", async change => {
    mocks.retrieveSession.mockResolvedValue({
      ...session(), ...change,
    });

    await expect(resume())
      .rejects.toThrow(`redirect ${orderUrl}`);

    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.markPaid).not.toHaveBeenCalled();
  });

  it.each([
    "https://checkout.stripe.com.example.com/test",
    "http://checkout.stripe.com/test",
  ])("rejects an unsafe payment URL %s", async url => {
    mocks.retrieveSession.mockResolvedValue({
      ...session(), url,
    });

    await expect(resume())
      .rejects.toThrow("INVALID_PAYMENT_URL");

    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });
});


describe("Payment recovery customer feedback", () => {
  function feedback() {
    return resumeOrderPaymentWithFeedback(
      "demo", "de", "o1", {},
    );
  }

  it("returns feedback when Stripe is unavailable", async () => {
    mocks.stripeAvailable = false;

    await expect(feedback()).resolves.toEqual({
      error: "unavailable",
    });

    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
  });

  it("returns feedback when session creation fails", async () => {
    mocks.createSession.mockRejectedValue(
      new Error("Stripe unavailable"),
    );

    await expect(feedback()).resolves.toEqual({
      error: "unavailable",
    });

    expect(mocks.cancelOrder).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
  });

  it("returns feedback when session retrieval fails", async () => {
    mocks.retrieveSession.mockRejectedValue(
      new Error("Stripe unavailable"),
    );

    await expect(feedback()).resolves.toEqual({
      error: "unavailable",
    });

    expect(mocks.markPaid).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
  });

  it.each([
    NaN,
    Infinity,
    1.5,
  ])("rejects invalid session expiration %s", async expires_at => {
    mocks.retrieveSession.mockResolvedValue({
      ...session(),
      expires_at,
    });

    await expect(feedback()).resolves.toEqual({
      error: "status",
    });

    expect(mocks.markPaid).not.toHaveBeenCalled();
    expect(mocks.cancelOrder).not.toHaveBeenCalled();
    expect(mocks.clearCart).not.toHaveBeenCalled();
  });

  it("returns feedback for an expired session", async () => {
    mocks.retrieveSession.mockResolvedValue({
      ...session(),
      status: "expired",
    });

    await expect(feedback()).resolves.toEqual({
      error: "status",
    });

    expect(mocks.cancelOrder).not.toHaveBeenCalled();
  });

  it("still redirects to a valid payment session", async () => {
    await expect(feedback())
      .rejects.toThrow(`redirect ${stripeUrl}`);
  });

  it("does not bypass order authorization", async () => {
    mocks.getCookie.mockReturnValue(undefined);

    await expect(feedback())
      .rejects.toThrow("ORDER_ACCESS_DENIED");

    expect(mocks.findFirst).not.toHaveBeenCalled();
  });
});
