import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getStore: vi.fn(),
  getBase: vi.fn(),
  getStoreAdminAccess: vi.fn(),
  orderAggregate: vi.fn(),
  orderCount: vi.fn(),
  orderFindMany: vi.fn(),
  orderFindFirst: vi.fn(),
  productCount: vi.fn(),
  productFindMany: vi.fn(),
  productFindFirst: vi.fn(),
  inventoryCount: vi.fn(),
  locationFindMany: vi.fn(),
  redirect: vi.fn(),
  forbidden: vi.fn(),
  notFound: vi.fn(),
}));

vi.mock("@/lib/tenant", () => ({
  getStore: mocks.getStore,
  getBase: mocks.getBase,
}));

vi.mock("@/lib/authorization", () => ({
  getStoreAdminAccess: mocks.getStoreAdminAccess,
}));

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
  forbidden: mocks.forbidden,
  notFound: mocks.notFound,
}));

vi.mock("@/lib/db", () => ({
  db: {
    order: {
      aggregate: mocks.orderAggregate,
      count: mocks.orderCount,
      findMany: mocks.orderFindMany,
      findFirst: mocks.orderFindFirst,
    },
    product: {
      count: mocks.productCount,
      findMany: mocks.productFindMany,
      findFirst: mocks.productFindFirst,
    },
    inventoryLevel: {
      count: mocks.inventoryCount,
    },
    location: {
      findMany: mocks.locationFindMany,
    },
  },
}));

vi.mock("./actions", () => ({
  updateProduct: vi.fn(),
  setOrderStatus: vi.fn(),
}));

vi.mock("./products/[id]/product-form", () => ({
  ProductForm: () => null,
  default: () => null,
}));

import AdminDashboard from "./page";
import AdminProducts from "./products/page";
import AdminOrders from "./orders/page";
import AdminProductDetail from "./products/[id]/page";
import AdminOrderDetail from "./orders/[id]/page";

const params = Promise.resolve({ site: "demo" });
const detailParams = Promise.resolve({
  site: "demo",
  id: "synthetic-item",
});
const searchParams = Promise.resolve({});

const pages = [
  {
    name: "Dashboard",
    run: () => AdminDashboard({ params, searchParams }),
  },
  {
    name: "Products",
    run: () => AdminProducts({ params, searchParams }),
  },
  {
    name: "Orders",
    run: () => AdminOrders({ params, searchParams }),
  },
  {
    name: "Product Details",
    run: () => AdminProductDetail({
      params: detailParams,
      searchParams,
    }),
  },
  {
    name: "Order Details",
    run: () => AdminOrderDetail({
      params: detailParams,
      searchParams,
    }),
  },
];

const queries = [
  mocks.orderAggregate,
  mocks.orderCount,
  mocks.orderFindMany,
  mocks.orderFindFirst,
  mocks.productCount,
  mocks.productFindMany,
  mocks.productFindFirst,
  mocks.inventoryCount,
  mocks.locationFindMany,
];

function expectNoBusinessReads() {
  for (const query of queries) {
    expect(query).not.toHaveBeenCalled();
  }
}

beforeEach(() => {
  vi.resetAllMocks();

  mocks.getStore.mockResolvedValue({
    id: "synthetic-store",
    slug: "demo",
    currency: "CHF",
    name: "Synthetic Store",
    defaultLocale: "de",
  });

  mocks.getBase.mockResolvedValue("/s/demo");

  mocks.redirect.mockImplementation(() => {
    throw new Error("REDIRECT");
  });

  mocks.forbidden.mockImplementation(() => {
    throw new Error("FORBIDDEN");
  });

  mocks.notFound.mockImplementation(() => {
    throw new Error("NOT_FOUND");
  });
});

describe.each(pages)("$name: independent access boundary", ({ run }) => {
  it("redirects anonymous visitors before business reads", async () => {
    mocks.getStoreAdminAccess.mockResolvedValue({
      allowed: false,
      reason: "UNAUTHORIZED",
    });

    await expect(run()).rejects.toThrow("REDIRECT");

    expect(mocks.redirect).toHaveBeenCalledWith("/login");
    expect(mocks.getStoreAdminAccess)
      .toHaveBeenCalledWith("synthetic-store");

    expectNoBusinessReads();
  });

  it("rejects users without store access before business reads", async () => {
    mocks.getStoreAdminAccess.mockResolvedValue({
      allowed: false,
      reason: "FORBIDDEN",
    });

    await expect(run()).rejects.toThrow("FORBIDDEN");

    expect(mocks.forbidden).toHaveBeenCalledOnce();
    expectNoBusinessReads();
  });

  it("fails closed if authorization cannot be resolved", async () => {
    mocks.getStoreAdminAccess.mockRejectedValue(
      new Error("SYNTHETIC_AUTH_FAILURE"),
    );

    await expect(run()).rejects.toThrow("SYNTHETIC_AUTH_FAILURE");

    expectNoBusinessReads();
  });

  it("rejects unknown effective roles", async () => {
    mocks.getStoreAdminAccess.mockResolvedValue({
      allowed: true,
      role: "UNKNOWN",
      scope: "STORE",
      user: { id: "synthetic-user" },
    });

    await expect(run()).rejects.toThrow("FORBIDDEN");

    expectNoBusinessReads();
  });
});

describe("STAFF: authorized detail reads", () => {
  beforeEach(() => {
    mocks.getStoreAdminAccess.mockResolvedValue({
      allowed: true,
      role: "STAFF",
      scope: "STORE",
      user: { id: "synthetic-staff" },
    });
  });

  it("scopes product lookup to the authorized store", async () => {
    mocks.productFindFirst.mockResolvedValue(null);
    mocks.locationFindMany.mockResolvedValue([]);

    await expect(
      AdminProductDetail({
        params: detailParams,
        searchParams,
      }),
    ).rejects.toThrow("NOT_FOUND");

    expect(mocks.productFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "synthetic-item",
          storeId: "synthetic-store",
        }),
      }),
    );
  });

  it("scopes order lookup to the authorized store", async () => {
    mocks.orderFindFirst.mockResolvedValue(null);

    await expect(
      AdminOrderDetail({
        params: detailParams,
        searchParams,
      }),
    ).rejects.toThrow("NOT_FOUND");

    expect(mocks.orderFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "synthetic-item",
          storeId: "synthetic-store",
        }),
      }),
    );
  });
});
