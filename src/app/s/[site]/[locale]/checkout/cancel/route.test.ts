import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { NextRequest } from "next/server";
import {
  checkoutCartCookieName,
  createCartIdentity,
  verifyCartIdentity,
} from "@/lib/checkout-cart-identity";
import {
  createOrderAccessToken,
  orderAccessCookieName,
} from "@/lib/order-access";

const mocks = vi.hoisted(() => ({
  getCookie: vi.fn(),
  findFirst: vi.fn(),
  readCart: vi.fn(),
  writeCart: vi.fn(),
  cancelOrderSafely: vi.fn(),
  getStoreAndLocale: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.getCookie }),
}));

vi.mock("@/lib/db", () => ({
  db: { order: { findFirst: mocks.findFirst } },
}));

vi.mock("@/lib/cart", () => ({
  readCart: mocks.readCart,
  writeCart: mocks.writeCart,
}));

vi.mock("@/lib/orders", () => ({
  cancelOrderSafely: mocks.cancelOrderSafely,
}));

vi.mock("@/lib/tenant", () => ({
  getStoreAndLocale: mocks.getStoreAndLocale,
}));

import { GET, POST } from "./route";

const origin = "http://localhost:3000";
const base = "/s/demo/en";
const url = `${origin}${base}/checkout/cancel`;
const secret = "a".repeat(64);

let cartToken = "";

const order = {
  checkoutKey: "",
  id: "order-1",
  storeId: "store-1",
  status: "PENDING",
  items: [
    { variantId: "variant-1", quantity: 2 },
  ],
};

const context = {
  params: Promise.resolve({
    site: "demo",
    locale: "en",
  }),
};

function authorize(
  storeId = "store-1",
  orderId = "order-1",
) {
  mocks.getCookie.mockImplementation((name: string) =>
    name === orderAccessCookieName(storeId, orderId)
      ? {
          name,
          value: createOrderAccessToken(
            storeId, orderId, secret,
          ),
        }
      : name === checkoutCartCookieName(storeId)
        ? { name, value: cartToken }
        : undefined,
  );
}

function get(orderId = "order-1") {
  return GET(
    new NextRequest(
      `${url}?order=${encodeURIComponent(orderId)}`,
      {
        headers: { "x-store-base": "/s/demo" },
      },
    ),
    context,
  );
}

function post(
  ids = ["order-1"],
  requestOrigin: string | null = origin,
) {
  const body = new URLSearchParams();

  for (const id of ids) body.append("order", id);

  const headers = new Headers({
    "x-store-base": "/s/demo",
    "content-type": "application/x-www-form-urlencoded",
  });

  if (requestOrigin !== null) {
    headers.set("origin", requestOrigin);
  }

  return POST(
    new NextRequest(url, {
      method: "POST",
      headers,
      body,
    }),
    context,
  );
}

function expectNoMutation() {
  expect(mocks.cancelOrderSafely).not.toHaveBeenCalled();
  expect(mocks.writeCart).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("BETTER_AUTH_SECRET", secret);

  mocks.getStoreAndLocale.mockResolvedValue({
    store: { id: "store-1", slug: "demo" },
    locale: "en",
  });

  cartToken = createCartIdentity("store-1", secret);

  order.checkoutKey = verifyCartIdentity(
    cartToken, "store-1", secret,
  )!;

  mocks.findFirst.mockResolvedValue(order);
  mocks.readCart.mockResolvedValue([]);
  mocks.cancelOrderSafely.mockResolvedValue(true);

  authorize();
});

afterEach(() => vi.unstubAllEnvs());

describe("Checkout cancellation route security", () => {
  it("does not restore an old order into a new cart", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order,
      status: "CANCELLED",
    });

    cartToken = createCartIdentity("store-1", secret);

    await post();

    expectNoMutation();
  });

  it("rejects restoration without a signed cart identity", async () => {
    cartToken = "";

    await post();

    expectNoMutation();
  });

  it("rejects restoration of an unbound legacy order", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order,
      checkoutKey: null,
      status: "CANCELLED",
    });

    await post();

    expectNoMutation();
  });

  it("does not restore twice after identity renewal", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order,
      status: "CANCELLED",
    });

    mocks.writeCart.mockImplementation(async () => {
      cartToken = createCartIdentity("store-1", secret);
    });

    await post();
    await post();

    expect(mocks.writeCart).toHaveBeenCalledOnce();
  });


  it("GET redirects without reading or mutating orders", async () => {
    const response = await get();

    expect(response.status).toBe(307);
    expect(response.headers.get("location"))
      .toBe(`${origin}${base}/order/order-1`);

    expect(mocks.findFirst).not.toHaveBeenCalled();
    expect(mocks.readCart).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("GET rejects missing authorization", async () => {
    mocks.getCookie.mockReturnValue(undefined);

    expect((await get()).status).toBe(404);
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("GET rejects access to another order", async () => {
    expect((await get("order-2")).status).toBe(404);
    expectNoMutation();
  });

  it("POST rejects a foreign origin", async () => {
    expect((await post(
      ["order-1"], "https://foreign.example",
    )).status).toBe(403);

    expect(mocks.findFirst).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("POST rejects a missing origin", async () => {
    expect((await post(["order-1"], null)).status).toBe(403);
    expectNoMutation();
  });

  it.each([
    { ids: [] },
    { ids: [""] },
    { ids: ["order-1", "order-2"] },
    { ids: ["x".repeat(129)] },
  ])("rejects malformed order identifiers %j", async ({ ids }) => {
    expect((await post(ids)).status).toBe(400);
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("POST rejects missing authorization", async () => {
    mocks.getCookie.mockReturnValue(undefined);

    expect((await post()).status).toBe(404);
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("POST rejects another order", async () => {
    authorize("store-1", "order-2");

    expect((await post()).status).toBe(404);
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("POST rejects another store", async () => {
    authorize("store-2", "order-1");

    expect((await post()).status).toBe(404);
    expect(mocks.findFirst).not.toHaveBeenCalled();
    expectNoMutation();
  });

  it("rejects a missing order", async () => {
    mocks.findFirst.mockResolvedValue(null);

    expect((await post()).status).toBe(404);
    expectNoMutation();
  });

  it.each(["PAID", "FULFILLED", "REFUNDED"])(
    "does not cancel or restore a %s order",
    async status => {
      mocks.findFirst.mockResolvedValue({
        ...order, status,
      });

      const response = await post();

      expect(response.status).toBe(303);
      expect(response.headers.get("location"))
        .toBe(`${origin}${base}/order/order-1`);

      expectNoMutation();
    },
  );

  it("restores the cart only after confirmed cancellation", async () => {
    const response = await post();

    expect(response.status).toBe(303);
    expect(response.headers.get("location"))
      .toBe(`${origin}${base}/cart`);

    expect(mocks.cancelOrderSafely)
      .toHaveBeenCalledExactlyOnceWith(
        "store-1", "order-1",
      );

    expect(mocks.writeCart)
      .toHaveBeenCalledExactlyOnceWith(
        "store-1",
        [{ v: "variant-1", q: 2 }],
        { renewCheckoutIdentity: true },
      );

    expect(
      mocks.cancelOrderSafely.mock.invocationCallOrder[0],
    ).toBeLessThan(
      mocks.writeCart.mock.invocationCallOrder[0],
    );
  });

  it("does not restore when cancellation is unconfirmed", async () => {
    mocks.cancelOrderSafely.mockResolvedValue(false);

    const response = await post();

    expect(response.headers.get("location"))
      .toBe(`${origin}${base}/order/order-1`);

    expect(mocks.writeCart).not.toHaveBeenCalled();
  });

  it("restores when the webhook wins the cancellation race", async () => {
    mocks.cancelOrderSafely.mockResolvedValue(false);

    mocks.findFirst
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce({ status: "CANCELLED" });

    expect((await post()).status).toBe(303);

    expect(mocks.writeCart)
      .toHaveBeenCalledExactlyOnceWith(
        "store-1",
        [{ v: "variant-1", q: 2 }],
        { renewCheckoutIdentity: true },
      );
  });

  it("restores an already cancelled order without cancelling again", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order,
      status: "CANCELLED",
    });

    expect((await post()).status).toBe(303);
    expect(mocks.cancelOrderSafely).not.toHaveBeenCalled();
    expect(mocks.writeCart).toHaveBeenCalledOnce();
  });

  it("preserves existing cart quantities", async () => {
    mocks.readCart.mockResolvedValue([
      { v: "variant-1", q: 3 },
      { v: "variant-2", q: 1 },
    ]);

    await post();

    expect(mocks.writeCart)
      .toHaveBeenCalledExactlyOnceWith(
        "store-1",
        [
          { v: "variant-1", q: 3 },
          { v: "variant-2", q: 1 },
        ],
        { renewCheckoutIdentity: true },
      );
  });

  it("does not cancel if restoration exceeds cart limits", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order,
      items: [
        { variantId: "variant-1", quantity: 100 },
      ],
    });

    const response = await post();

    expect(response.headers.get("location"))
      .toBe(`${origin}${base}/cart?error=cartLimit`);

    expectNoMutation();
  });

  it("cancels safely without restoring an empty cart", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order,
      items: [{ variantId: null, quantity: 2 }],
    });

    const response = await post();

    expect(response.status).toBe(303);
    expect(response.headers.get("location"))
      .toBe(`${origin}${base}/order/order-1`);

    expect(mocks.cancelOrderSafely)
      .toHaveBeenCalledExactlyOnceWith("store-1", "order-1");

    expect(mocks.writeCart).not.toHaveBeenCalled();
  });

  it("preserves existing entries when an ordered variant was deleted", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order,
      status: "CANCELLED",
      items: [{ variantId: null, quantity: 2 }],
    });

    mocks.readCart.mockResolvedValue([
      { v: "variant-2", q: 3 },
    ]);

    const response = await post();

    expect(response.status).toBe(303);
    expect(response.headers.get("location"))
      .toBe(`${origin}${base}/cart`);

    expect(mocks.cancelOrderSafely).not.toHaveBeenCalled();

    expect(mocks.writeCart)
      .toHaveBeenCalledExactlyOnceWith(
        "store-1",
        [{ v: "variant-2", q: 3 }],
        { renewCheckoutIdentity: true },
      );
  });

  it("does not restore when payment wins the cancellation race", async () => {
    mocks.cancelOrderSafely.mockResolvedValue(false);

    mocks.findFirst
      .mockResolvedValueOnce(order)
      .mockResolvedValueOnce({ status: "PAID" });

    const response = await post();

    expect(response.status).toBe(303);
    expect(response.headers.get("location"))
      .toBe(`${origin}${base}/order/order-1`);

    expect(mocks.writeCart).not.toHaveBeenCalled();
  });

  it("does not multiply quantities across concurrent recovery requests", async () => {
    mocks.findFirst.mockResolvedValue({
      ...order,
      status: "CANCELLED",
    });

    mocks.readCart.mockImplementation(async () => [
      { v: "variant-2", q: 3 },
    ]);

    const responses = await Promise.all([
      post(),
      post(),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(303);
      expect(response.headers.get("location"))
        .toBe(`${origin}${base}/cart`);
    }

    expect(mocks.cancelOrderSafely).not.toHaveBeenCalled();
    expect(mocks.writeCart).toHaveBeenCalledTimes(2);

    for (const call of mocks.writeCart.mock.calls) {
      expect(call).toEqual([
        "store-1",
        [
          { v: "variant-2", q: 3 },
          { v: "variant-1", q: 2 },
        ],
        { renewCheckoutIdentity: true },
      ]);
    }
  });

  it("does not restore from concurrent requests when payment wins", async () => {
    mocks.findFirst.mockImplementation(async (query) =>
      query.select?.status
        ? { status: "PAID" }
        : order,
    );

    mocks.readCart.mockImplementation(async () => []);
    mocks.cancelOrderSafely.mockResolvedValue(false);

    const responses = await Promise.all([
      post(),
      post(),
    ]);

    for (const response of responses) {
      expect(response.status).toBe(303);
      expect(response.headers.get("location"))
        .toBe(`${origin}${base}/order/order-1`);
    }

    expect(mocks.cancelOrderSafely).toHaveBeenCalledTimes(2);
    expect(mocks.writeCart).not.toHaveBeenCalled();
  });

  it("does not restore if Stripe verification throws", async () => {
    mocks.cancelOrderSafely.mockRejectedValue(
      new Error("Stripe unavailable"),
    );

    await expect(post()).rejects.toThrow("Stripe unavailable");

    expect(mocks.writeCart).not.toHaveBeenCalled();
  });
});
