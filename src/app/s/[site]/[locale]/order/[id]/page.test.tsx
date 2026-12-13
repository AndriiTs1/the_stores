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
  notFound: vi.fn(() => {
    throw new Error("NOT_FOUND");
  }),
  getStoreAndLocale: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mocks.getCookie }),
}));

vi.mock("next/navigation", () => ({
  notFound: mocks.notFound,
}));

vi.mock("@/lib/db", () => ({
  db: { order: { findFirst: mocks.findFirst } },
}));

vi.mock("@/lib/tenant", () => ({
  getStoreAndLocale: mocks.getStoreAndLocale,
  getBase: async () => "/s/demo",
  languageAlternates: async () => ({}),
}));

vi.mock("@/components/order-summary", () => ({
  OrderSummary: () => null,
}));

import OrderPage from "./page";

const secret = "a".repeat(64);

function authorize(
  storeId = "store-1",
  orderId = "order-1",
  signingSecret = secret,
  now = Math.floor(Date.now() / 1000),
) {
  mocks.getCookie.mockImplementation((name: string) =>
    name === orderAccessCookieName(storeId, orderId)
      ? {
          name,
          value: createOrderAccessToken(
            storeId, orderId, signingSecret, now,
          ),
        }
      : undefined,
  );
}

function openOrder(
  id = "order-1",
  search: Record<string, string> = {},
) {
  return OrderPage({
    params: Promise.resolve({
      site: "demo",
      locale: "en",
      id,
    }),
    searchParams: Promise.resolve(search),
  });
}

beforeEach(() => {
  vi.resetAllMocks();

  mocks.notFound.mockImplementation(() => {
    throw new Error("NOT_FOUND");
  });

  vi.stubEnv("BETTER_AUTH_SECRET", secret);

  mocks.getStoreAndLocale.mockResolvedValue({
    store: {
      id: "store-1",
      slug: "demo",
      vatRateBp: 810,
    },
    locale: "en",
  });

  mocks.findFirst.mockResolvedValue({
    id: "order-1",
    storeId: "store-1",
    number: 1001,
    status: "PENDING",
    currency: "CHF",
    subtotal: 10000,
    shipping: 0,
    total: 10000,
    vatAmount: 749,
    items: [],
  });

  authorize();
});

afterEach(() => vi.unstubAllEnvs());

describe("Customer order page security", () => {
  it("rejects a missing access cookie before reading the order", async () => {
    mocks.getCookie.mockReturnValue(undefined);

    await expect(openOrder()).rejects.toThrow("NOT_FOUND");

    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("rejects access to another order", async () => {
    await expect(openOrder("order-2"))
      .rejects.toThrow("NOT_FOUND");

    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("rejects access from another store", async () => {
    authorize("store-2");

    await expect(openOrder()).rejects.toThrow("NOT_FOUND");

    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("rejects a token signed with another secret", async () => {
    authorize("store-1", "order-1", "b".repeat(64));

    await expect(openOrder()).rejects.toThrow("NOT_FOUND");

    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("rejects an expired access token", async () => {
    authorize(
      "store-1",
      "order-1",
      secret,
      Math.floor(Date.now() / 1000) - 31 * 86400,
    );

    await expect(openOrder()).rejects.toThrow("NOT_FOUND");

    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("fails closed when signing configuration is missing", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "");

    await expect(openOrder()).rejects.toThrow("NOT_FOUND");

    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("does not accept a Stripe session ID as authorization", async () => {
    mocks.getCookie.mockReturnValue(undefined);

    await expect(openOrder("order-1", {
      session_id: "cs_test_example",
    })).rejects.toThrow("NOT_FOUND");

    expect(mocks.findFirst).not.toHaveBeenCalled();
  });

  it("restricts authorized order reads to the current store", async () => {
    await expect(openOrder()).resolves.toBeDefined();

    expect(mocks.findFirst).toHaveBeenCalledExactlyOnceWith({
      where: {
        id: "order-1",
        storeId: "store-1",
      },
      include: { items: true },
    });
  });

  it("returns not found for a missing authorized order", async () => {
    mocks.findFirst.mockResolvedValue(null);

    await expect(openOrder()).rejects.toThrow("NOT_FOUND");
  });

  it.each([
    "PENDING",
    "PAID",
    "FULFILLED",
    "CANCELLED",
    "REFUNDED",
  ])("renders %s without financial mutations", async status => {
    mocks.findFirst.mockResolvedValue({
      id: "order-1",
      storeId: "store-1",
      number: 1001,
      status,
      currency: "CHF",
      subtotal: 10000,
      shipping: 0,
      total: 10000,
      vatAmount: 749,
      items: [],
    });

    await expect(openOrder("order-1", {
      session_id: "cs_test_example",
    })).resolves.toBeDefined();

    expect(mocks.findFirst).toHaveBeenCalledOnce();
  });
});
