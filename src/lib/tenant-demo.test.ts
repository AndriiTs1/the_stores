import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  access: false,
  action: false,
  stores: {} as Record<string, { id: string; slug: string; name: string }>,
}));

vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T>(fn: T) => fn }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(state.action ? { "next-action": "abc" } : {}),
}));
vi.mock("./demo-access", () => ({ hasDemoAccess: async () => state.access }));
vi.mock("./db", () => ({
  db: {
    store: { findUnique: async ({ where }: { where: { slug: string } }) => state.stores[where.slug] ?? null },
    domain: { findUnique: async () => null },
  },
}));

import { getStore } from "./tenant";

describe("demo storefront in getStore", () => {
  beforeEach(() => {
    state.access = false;
    state.action = false;
    state.stores = { demo: { id: "store-demo", slug: "demo", name: "The stores" } };
  });

  it("does not exist without a demo session", async () => {
    await expect(getStore("avenue")).rejects.toThrow("NOT_FOUND");
  });

  it("shows the source catalog under the demo branding in a demo session", async () => {
    state.access = true;
    const store = await getStore("avenue");
    expect(store).toMatchObject({ id: "store-demo", slug: "avenue", name: "AVENUE" });
  });

  it("never reaches a server action, even in a demo session", async () => {
    state.access = true;
    state.action = true;
    await expect(getStore("avenue")).rejects.toThrow("NOT_FOUND");
  });

  it("leaves a real store with the same slug untouched", async () => {
    state.stores.avenue = { id: "store-avenue", slug: "avenue", name: "Avenue AG" };
    expect(await getStore("avenue")).toMatchObject({ id: "store-avenue", name: "Avenue AG" });
  });

  it("does not turn unknown slugs into stores", async () => {
    state.access = true;
    await expect(getStore("atelier")).rejects.toThrow("NOT_FOUND");
  });
});
