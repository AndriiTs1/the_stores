/** The phone bottom bar's tabs, in order. */
export const TABS = ["start", "categories", "sell", "wishlist", "account"] as const;
export type Tab = (typeof TABS)[number];

/**
 * Path inside the store, without the store prefix: "/s/demo/de/cart" → "/de/cart" (opened by path, base "/s/demo"),
 * "/de/cart" stays as is on the store's own (sub)domain (base "").
 */
export function storePath(pathname: string, base: string): string {
  if (base && (pathname === base || pathname.startsWith(`${base}/`))) return pathname.slice(base.length);
  return pathname.replace(/^\/s\/[^/]+/, ""); // pathname as rewritten by the proxy (/s/<site>/…)
}

/** Where a tab leads: a path after the locale ("" = the store home). */
const TAB_PATH: Record<Tab, string> = {
  start: "",
  categories: "/categories",
  sell: "/sell",
  wishlist: "/wishlist",
  account: "/account",
};

export function tabHref(tab: Tab, base: string, locale: string): string {
  return `${base}/${locale}${TAB_PATH[tab]}`;
}

/**
 * The tab a page belongs to, from its path inside the store ("/de/collections/herren"):
 * home and product pages → Start; the category screen and every listing reached from it → Categories;
 * the sell page → Sell; the account screen and the information pages it links to → Account. Search, cart, checkout → none.
 */
export function activeTab(path: string, locale: string): Tab | null {
  const home = `/${locale}`;
  if (path !== home && !path.startsWith(`${home}/`)) return null;
  const rest = path.slice(home.length).replace(/\/$/, "");
  if (rest === "" || rest.startsWith("/p/")) return "start";
  if (/^\/(categories|collections|brands|sale)(\/|$)/.test(rest)) return "categories";
  if (/^\/sell(\/|$)/.test(rest)) return "sell";
  if (/^\/wishlist(\/|$)/.test(rest)) return "wishlist";
  if (/^\/(account|info)(\/|$)/.test(rest)) return "account";
  return null;
}

/**
 * Where a tab of the customer bottom bar leads (one bar for the platform and every store, ADR-INDEX-022).
 * - Wishlist: always the shared wishlist of this host, /<locale>/wishlist. On the platform host it shows the lists
 *   of every store; on a store's own (sub)domain the proxy serves that store's list there (one host, one storage).
 * - Platform pages: Start is the platform root, Categories the Outlet's categories (the only direction with a
 *   platform-level catalog today), Sell the platform's Sell page.
 * - Store pages: the store's own tabs under its base (keeping the chosen line is the caller's: useLineHref).
 */
export function customerTabHref(tab: Tab, scope: "storefront" | "platform", base: string, locale: string): string {
  if (tab === "wishlist") return `/${locale}/wishlist`;
  if (scope === "platform") return tab === "categories" ? `/${locale}/outlet/categories` : tabHref(tab, "", locale);
  return tabHref(tab, base, locale);
}
