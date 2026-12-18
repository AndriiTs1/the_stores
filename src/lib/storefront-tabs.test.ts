import { describe, expect, it } from "vitest";
import { activeTab, customerTabHref, storePath, tabHref, TABS } from "./storefront-tabs";

describe("activeTab", () => {
  it("each of the five tabs is active on its own screen", () => {
    expect(activeTab("/de", "de")).toBe("start");
    expect(activeTab("/de/categories", "de")).toBe("categories");
    expect(activeTab("/de/sell", "de")).toBe("sell");
    expect(activeTab("/de/wishlist", "de")).toBe("wishlist");
    expect(activeTab("/de/account", "de")).toBe("account");
  });

  it("pages reached from a tab keep it active", () => {
    expect(activeTab("/fr/p/hoodie-hilltop", "fr")).toBe("start");
    expect(activeTab("/fr/collections/herren", "fr")).toBe("categories");
    expect(activeTab("/fr/categories/t-shirts", "fr")).toBe("categories");
    expect(activeTab("/fr/brands/muster-sport", "fr")).toBe("categories");
    expect(activeTab("/fr/sale", "fr")).toBe("categories");
    expect(activeTab("/fr/info/impressum", "fr")).toBe("account");
    expect(activeTab("/de/", "de")).toBe("start");
  });

  it("search, cart, checkout and other languages' paths belong to no tab", () => {
    expect(activeTab("/de/search", "de")).toBeNull();
    expect(activeTab("/de/cart", "de")).toBeNull();
    expect(activeTab("/de/checkout", "de")).toBeNull();
    expect(activeTab("/en/categories", "de")).toBeNull();
    expect(activeTab("/de-luxe", "de")).toBeNull();
  });
});

describe("tabHref + storePath: moving between the five tabs", () => {
  it("every tab's link leads back to that tab, opened by path or on the store's own domain", () => {
    for (const base of ["/s/demo", ""]) {
      for (const tab of TABS) {
        const href = tabHref(tab, base, "it");
        expect(activeTab(storePath(href, base), "it")).toBe(tab);
      }
    }
  });

  it("strips the store prefix, also when the proxy rewrote a custom domain to /s/<host>", () => {
    expect(storePath("/s/demo/de/cart", "/s/demo")).toBe("/de/cart");
    expect(storePath("/de/cart", "")).toBe("/de/cart");
    expect(storePath("/s/shop.example.ch/de/cart", "")).toBe("/de/cart");
  });
});

describe("customerTabHref (one bottom bar for the platform and every store)", () => {
  it("Wishlist is always the shared wishlist of this host, in the page's language", () => {
    expect(customerTabHref("wishlist", "platform", "", "de")).toBe("/de/wishlist");
    expect(customerTabHref("wishlist", "storefront", "/s/demo", "fr")).toBe("/fr/wishlist");
    expect(customerTabHref("wishlist", "storefront", "", "it")).toBe("/it/wishlist"); // a store's own domain
  });

  it("platform pages: Start, Outlet categories, Sell and Account of the platform", () => {
    expect(customerTabHref("start", "platform", "", "en")).toBe("/en");
    expect(customerTabHref("categories", "platform", "", "en")).toBe("/en/outlet/categories");
    expect(customerTabHref("sell", "platform", "", "en")).toBe("/en/sell");
    expect(customerTabHref("account", "platform", "", "en")).toBe("/en/account");
  });

  it("store pages: the store's own tabs under its base, by path or on its own domain", () => {
    for (const tab of ["start", "categories", "sell", "account"] as const) {
      expect(customerTabHref(tab, "storefront", "/s/avenue", "de")).toBe(tabHref(tab, "/s/avenue", "de"));
      expect(customerTabHref(tab, "storefront", "", "de")).toBe(tabHref(tab, "", "de"));
    }
  });

  it("every tab keeps the language", () => {
    for (const locale of ["de", "fr", "it", "en"]) {
      for (const tab of TABS) {
        for (const scope of ["platform", "storefront"] as const) {
          expect(customerTabHref(tab, scope, "/s/demo", locale)).toMatch(new RegExp(`(^|/)${locale}(/|$)`));
        }
      }
    }
  });
});
