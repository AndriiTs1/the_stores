import { describe, expect, it } from "vitest";
import { demoStoreRequestAllowed, isDemoPreviewPath, isDemoStoreSlug } from "./demo-mode";

describe("demo storefronts", () => {
  it("knows AVENUE only", () => {
    expect(isDemoStoreSlug("avenue")).toBe(true);
    expect(isDemoStoreSlug("demo")).toBe(false);
    expect(isDemoStoreSlug("toString")).toBe(false);
  });

  it("render storefront pages", () => {
    for (const path of ["", "/de", "/de/products", "/fr/p/hoodie-hilltop", "/it/search", "/en/cart",
      "/de/checkout", "/de/account", "/de/wishlist", "/de/categories/herren", "/de/info/versand", "/de/icon"]) {
      expect(demoStoreRequestAllowed("GET", path), path).toBe(true);
    }
    expect(demoStoreRequestAllowed("HEAD", "/de")).toBe(true);
  });

  it("refuse writes, checkout steps, orders and the admin", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      expect(demoStoreRequestAllowed(method, "/de/p/hoodie-hilltop"), method).toBe(false);
    }
    for (const path of ["/admin", "/admin/orders", "/de/checkout/initialize", "/de/checkout/cancel",
      "/de/order/abc", "/de/unknown"]) {
      expect(demoStoreRequestAllowed("GET", path), path).toBe(false);
    }
  });
});

describe("demo preview pages kept out of search engines", () => {
  it("covers the Outlet cards, demo storefronts, account entry and /demo", () => {
    expect(isDemoPreviewPath(null, "/de/outlet")).toBe(true);
    expect(isDemoPreviewPath(null, "/fr/outlet/offers")).toBe(true);
    expect(isDemoPreviewPath(null, "/demo")).toBe(true);
    expect(isDemoPreviewPath("avenue", "/s/avenue/de/p/hoodie-hilltop")).toBe(true);
    expect(isDemoPreviewPath("demo", "/s/demo/de/account")).toBe(true);
  });

  it("leaves the public store pages indexable", () => {
    expect(isDemoPreviewPath("demo", "/s/demo/de")).toBe(false);
    expect(isDemoPreviewPath("demo", "/s/demo/de/p/windjacke-ridge")).toBe(false);
    expect(isDemoPreviewPath(null, "/de/impressum")).toBe(false);
  });
});
