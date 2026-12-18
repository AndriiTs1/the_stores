import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type FakeStore = { id: string; name: string; currency: string; locales: string[]; defaultLocale: string };

const mocks = vi.hoisted(() => ({
  findStore: vi.fn<(site: string) => Promise<FakeStore | null>>(),
  getProductCards: vi.fn(),
}));
// The page's own store rules (findStore) and catalog read (getProductCards: active products of one store).
vi.mock("@/lib/tenant", () => ({ findStore: mocks.findStore }));
vi.mock("@/lib/catalog", () => ({ getProductCards: mocks.getProductCards }));

import { dynamic, GET } from "./route";

const stores: Record<string, FakeStore> = {
  main: { id: "store-main", name: "Main", currency: "CHF", locales: ["de", "fr", "it", "en"], defaultLocale: "de" },
  outlet: { id: "store-outlet", name: "Outlet", currency: "CHF", locales: ["de"], defaultLocale: "de" },
};
const card = (id: string) => ({ id, title: id });

const request = (query: string) => new NextRequest(`http://localhost/api/wishlist?${query}`);

beforeEach(() => {
  mocks.findStore.mockReset().mockImplementation(async (slug) => stores[slug] ?? null);
  mocks.getProductCards.mockReset().mockImplementation(async (storeId: string, _l: string, where: { id: { in: string[] } }) => ({
    // Only what the store has (active): p-gone is not returned.
    cards: where.id.in.filter((id) => id !== "p-gone").map(card),
    hasMore: false,
  }));
});

describe("GET /api/wishlist", () => {
  it("is never cached and answers per request", async () => {
    expect(dynamic).toBe("force-dynamic");
    const response = await GET(request("locale=de"));
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("an invalid language: 400, nothing read", async () => {
    const response = await GET(request("locale=ru&items=main:p1"));
    expect(response.status).toBe(400);
    expect(mocks.findStore).not.toHaveBeenCalled();
  });

  it("two stores together, each from its own store only, in the lists' order", async () => {
    const response = await GET(request("locale=fr&items=main:p2&items=main:p1&items=outlet:o1&items=outlet:o2"));
    const { groups } = await response.json();
    expect(groups.map((g: { storeSlug: string; cards: { id: string }[] }) => [g.storeSlug, g.cards.map((c) => c.id)])).toEqual([
      ["main", ["p2", "p1"]],
      ["outlet", ["o1", "o2"]],
    ]);
    expect(mocks.getProductCards).toHaveBeenCalledWith("store-main", "fr", { id: { in: ["p2", "p1"] } }, 2);
    // The Outlet store has no French: its own default language.
    expect(mocks.getProductCards).toHaveBeenCalledWith("store-outlet", "de", { id: { in: ["o1", "o2"] } }, 2);
    expect(groups[1]).toMatchObject({ storeName: "Outlet", currency: "CHF", locale: "de" });
  });

  it("unknown or unreadable stores (e.g. a demo store without demo access) and removed products drop out", async () => {
    const response = await GET(request("locale=de&items=unknown:x1&items=main:p-gone&items=main:p1"));
    const { groups } = await response.json();
    expect(mocks.findStore).toHaveBeenCalledWith("unknown");
    expect(groups).toHaveLength(1);
    expect(groups[0].cards.map((c: { id: string }) => c.id)).toEqual(["p1"]);
  });

  it("malformed input is ignored, not looked up", async () => {
    const response = await GET(request("locale=de&items=..%2Fadmin:1&items=:x&items=main:"));
    expect((await response.json()).groups).toEqual([]);
    expect(mocks.findStore).not.toHaveBeenCalled();
  });
});
