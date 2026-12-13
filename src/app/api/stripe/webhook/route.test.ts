import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  retrieve: vi.fn(),
  retrieveIntent: vi.fn(),
  findUnique: vi.fn(),
  markOrderPaid: vi.fn(),
  cancelPendingOrder: vi.fn(),
  getStripe: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: { order: { findUnique: mocks.findUnique } },
}));

vi.mock("@/lib/orders", () => ({
  markOrderPaid: mocks.markOrderPaid,
  cancelPendingOrder: mocks.cancelPendingOrder,
}));

vi.mock("@/lib/payments", () => ({
  getStripe: mocks.getStripe,
}));

import { POST } from "./route";

const order = {
  status: "PENDING",
  checkoutKey: "checkout-1",
  total: 10900,
  currency: "CHF",
  paymentProvider: "stripe",
  paymentRef: "cs_test_123",
  store: { slug: "demo" },
};

const session = {
  id: "cs_test_123",
  mode: "payment",
  status: "complete",
  payment_status: "paid",
  amount_total: 10900,
  currency: "chf",
  metadata: {
    orderId: "order-1",
    store: "demo",
  },
};

function event(
  type = "checkout.session.completed",
  patch: Record<string, unknown> = {},
) {
  mocks.constructEvent.mockReturnValue({
    type,
    data: { object: { ...session, ...patch } },
  });
}

function request() {
  return POST(new Request(
    "http://localhost/api/stripe/webhook",
    {
      method: "POST",
      headers: { "stripe-signature": "test-signature" },
      body: "{}",
    },
  ));
}

function expectNoMutation() {
  expect(mocks.markOrderPaid).not.toHaveBeenCalled();
  expect(mocks.cancelPendingOrder).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_mock");

  mocks.getStripe.mockReturnValue({
    webhooks: { constructEvent: mocks.constructEvent },
    checkout: { sessions: { retrieve: mocks.retrieve } },
    paymentIntents: { retrieve: mocks.retrieveIntent },
  });

  mocks.findUnique.mockResolvedValue(order);
  mocks.retrieve.mockResolvedValue(session);
  event();
});

afterEach(() => vi.unstubAllEnvs());

describe("Stripe webhook security", () => {
  it("rejects missing configuration", async () => {
    mocks.getStripe.mockReturnValue(null);
    expect((await request()).status).toBe(501);
    expectNoMutation();
  });

  it("rejects invalid signatures before accessing orders", async () => {
    mocks.constructEvent.mockImplementation(() => {
      throw new Error("Invalid signature");
    });

    expect((await request()).status).toBe(400);
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("ignores unsupported events", async () => {
    event("payment_intent.created");
    expect((await request()).status).toBe(200);
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it.each([
    { metadata: {} },
    { metadata: { orderId: "order-1" } },
    { mode: "subscription" },
  ])("ignores invalid metadata or mode %j", async patch => {
    event("checkout.session.completed", patch);
    expect((await request()).status).toBe(200);
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it.each([
    { id: "cs_test_other" },
    { amount_total: 10899 },
    { currency: "eur" },
    { metadata: { orderId: "order-1", store: "other" } },
  ])("rejects mismatched payment %j", async patch => {
    event("checkout.session.completed", patch);
    expect((await request()).status).toBe(400);
    expectNoMutation();
  });

  it("rejects an unknown order", async () => {
    mocks.findUnique.mockResolvedValue(null);
    expect((await request()).status).toBe(400);
    expectNoMutation();
  });

  it("rejects a different payment provider", async () => {
    mocks.findUnique.mockResolvedValue({
      ...order,
      paymentProvider: "test",
    });

    expect((await request()).status).toBe(400);
    expectNoMutation();
  });

  it.each([
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
  ])("accepts verified payment %s", async type => {
    event(type);
    expect((await request()).status).toBe(200);

    expect(mocks.markOrderPaid)
      .toHaveBeenCalledExactlyOnceWith(
        "order-1", "stripe", "cs_test_123",
      );

    expect(mocks.cancelPendingOrder).not.toHaveBeenCalled();
  });

  it("does not mark an unpaid order as paid", async () => {
    event("checkout.session.completed", {
      payment_status: "unpaid",
    });

    expect((await request()).status).toBe(200);
    expectNoMutation();
  });

  it("rejects cancellation from another session", async () => {
    event("checkout.session.expired", {
      id: "cs_test_other",
      status: "expired",
      payment_status: "unpaid",
    });

    expect((await request()).status).toBe(400);
    expect(mocks.retrieve).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("cancels a verified expired unpaid session", async () => {
    const patch = {
      status: "expired",
      payment_status: "unpaid",
    };

    event("checkout.session.expired", patch);
    mocks.retrieve.mockResolvedValue({ ...session, ...patch });

    expect((await request()).status).toBe(200);

    expect(mocks.cancelPendingOrder)
      .toHaveBeenCalledExactlyOnceWith(
        "order-1", "cs_test_123",
      );
  });

  it("protects a payment confirmed after an earlier failure", async () => {
    event("checkout.session.async_payment_failed", {
      payment_status: "unpaid",
    });

    expect((await request()).status).toBe(200);

    expect(mocks.markOrderPaid)
      .toHaveBeenCalledExactlyOnceWith(
        "order-1", "stripe", "cs_test_123",
      );

    expect(mocks.cancelPendingOrder).not.toHaveBeenCalled();
  });

  it("does not cancel an active session", async () => {
    event("checkout.session.expired", {
      status: "expired",
      payment_status: "unpaid",
    });

    mocks.retrieve.mockResolvedValue({
      ...session,
      status: "open",
      payment_status: "unpaid",
    });

    expect((await request()).status).toBe(200);
    expectNoMutation();
  });

  it("preserves stock when provider verification fails", async () => {
    event("checkout.session.expired", {
      status: "expired",
      payment_status: "unpaid",
    });

    mocks.retrieve.mockRejectedValue(
      new Error("Stripe unavailable"),
    );

    await expect(request()).rejects.toThrow("Stripe unavailable");
    expectNoMutation();
  });

  it("rejects mismatched provider verification", async () => {
    event("checkout.session.expired", {
      status: "expired",
      payment_status: "unpaid",
    });

    mocks.retrieve.mockResolvedValue({
      ...session,
      amount_total: 1,
    });

    expect((await request()).status).toBe(400);
    expectNoMutation();
  });
});


describe("Webhook recovery and terminal payment protection", () => {
  it("requests retry before payment attachment", async () => {
    mocks.findUnique.mockResolvedValue({
      ...order,
      paymentProvider: null,
      paymentRef: null,
    });

    expect((await request()).status).toBe(503);
    expectNoMutation();
  });

  it("does not retry an unrelated reference-free order", async () => {
    mocks.findUnique.mockResolvedValue({
      ...order,
      checkoutKey: null,
      paymentProvider: null,
      paymentRef: null,
    });

    expect((await request()).status).toBe(400);
    expectNoMutation();
  });

  function failedPayment() {
    event("checkout.session.async_payment_failed", {
      payment_status: "unpaid",
    });

    mocks.retrieve.mockResolvedValue({
      ...session,
      payment_status: "unpaid",
      payment_intent: "pi_test_123",
    });
  }

  function intent() {
    return {
      id: "pi_test_123",
      metadata: { orderId: "order-1" },
      amount: 10900,
      amount_received: 0,
      currency: "chf",
      status: "canceled",
    };
  }

  it.each([
    "processing",
    "requires_payment_method",
    "requires_action",
    "requires_confirmation",
    "requires_capture",
    "succeeded",
  ])("preserves stock while intent is %s", async status => {
    failedPayment();

    mocks.retrieveIntent.mockResolvedValue({
      ...intent(), status,
    });

    expect((await request()).status).toBe(503);
    expectNoMutation();
  });

  it("releases stock after confirmed terminal cancellation", async () => {
    failedPayment();
    mocks.retrieveIntent.mockResolvedValue(intent());

    expect((await request()).status).toBe(200);

    expect(mocks.cancelPendingOrder)
      .toHaveBeenCalledExactlyOnceWith(
        "order-1", "cs_test_123",
      );

    expect(mocks.markOrderPaid).not.toHaveBeenCalled();
  });

  it.each([
    { id: "pi_other" },
    { amount: 1 },
    { currency: "eur" },
    { metadata: { orderId: "another-order" } },
  ])("rejects incompatible payment intent %j", async patch => {
    failedPayment();

    mocks.retrieveIntent.mockResolvedValue({
      ...intent(), ...patch,
    });

    expect((await request()).status).toBe(400);
    expectNoMutation();
  });

  it("preserves stock when money has been received", async () => {
    failedPayment();

    mocks.retrieveIntent.mockResolvedValue({
      ...intent(),
      amount_received: 100,
    });

    expect((await request()).status).toBe(503);
    expectNoMutation();
  });

  it("preserves stock without a payment intent", async () => {
    failedPayment();

    mocks.retrieve.mockResolvedValue({
      ...session,
      payment_status: "unpaid",
      payment_intent: null,
    });

    expect((await request()).status).toBe(503);
    expectNoMutation();
  });

  it("preserves stock when intent verification fails", async () => {
    failedPayment();

    mocks.retrieveIntent.mockRejectedValue(
      new Error("Stripe unavailable"),
    );

    await expect(request())
      .rejects.toThrow("Stripe unavailable");

    expectNoMutation();
  });
});
