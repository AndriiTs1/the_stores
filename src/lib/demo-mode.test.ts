import { describe, expect, it } from "vitest";
import { demoStoreRequestAllowed, isDemoStoreSlug } from "./demo-mode";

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
