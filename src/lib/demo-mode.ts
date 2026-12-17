/**
 * Demo mode: the design previews of local development on the hosted site — the Outlet store cards, the AVENUE
 * storefront and the registration form — open during development (PUBLIC_DESIGN_PREVIEW) or, once that is off, for a
 * signed owner session (cookie). It is visual only: no data is written and sign-up stays disabled on the server.
 * Shared by the proxy and the server, so nothing here may import server-only code.
 */
export const DEMO_COOKIE = "ts_demo";

/**
 * Development stage (owner decision, 2026-12-17): the design previews are open to every visitor of the hosted site,
 * as on localhost, without the demo code. Only the previews open; every server-side refusal stays. Set to false
 * before the commercial launch: the signed demo session (demo-access.ts) then gates the previews again.
 */
export const PUBLIC_DESIGN_PREVIEW = true;

/**
 * Demo storefronts that have no Store row in Production: shown from an existing store's catalog with their own
 * branding (the AVENUE row of the DEV database, 2026-12-14). A real store with the same slug always wins (tenant.ts).
 */
export const DEMO_STORES = {
  avenue: {
    source: "demo",
    name: "AVENUE",
    announcement: null,
    announcementHref: null,
    bannerEnabled: true,
    bannerEyebrow: { de: "AVENUE COLLECTION", fr: "AVENUE COLLECTION", it: "AVENUE COLLECTION", en: "AVENUE COLLECTION" },
    bannerTitle: {
      de: "Entdecke deinen Stil.",
      fr: "Découvrez votre style.",
      it: "Scopri il tuo stile.",
      en: "Discover your style.",
    },
    bannerText: null,
    bannerHref: null,
    bannerImageUrl: null,
    iconUrl: null,
    contactEmail: null,
  },
} as const;

export type DemoStoreSlug = keyof typeof DEMO_STORES;

export function isDemoStoreSlug(slug: string): slug is DemoStoreSlug {
  return Object.hasOwn(DEMO_STORES, slug);
}

/** Store pages a demo storefront may render: catalog, product, search, wishlist, cart, sign-in and info pages. */
const DEMO_STORE_PAGES = new Set([
  "", "products", "categories", "collections", "brands", "p", "search", "wishlist", "cart", "checkout", "account",
  "info", "sell", "icon", "apple-icon", "opengraph-image",
]);

/**
 * Whether a request to a demo storefront may proceed: only reads (GET, HEAD) of storefront pages. Writes, the
 * checkout and order routes and the store admin are refused before any page code runs.
 * `rest` is the path after /s/<slug>, e.g. "/de/p/hoodie" or "/admin".
 */
export function demoStoreRequestAllowed(method: string, rest: string): boolean {
  if (method !== "GET" && method !== "HEAD") return false;
  const [locale = "", page = "", sub = ""] = rest.split("/").filter(Boolean);
  if (!locale) return true; // /s/<slug> picks the language
  if (locale === "admin") return false;
  if (!DEMO_STORE_PAGES.has(page)) return false;
  return page !== "checkout" || sub === ""; // the checkout page itself, not initialize / cancel
}

/**
 * Pages that show demo data or a preview — the Outlet store cards, demo storefronts, the account entry with the
 * registration preview and /demo — kept out of search engines while previews are shown.
 * `site` is the store the proxy resolved (null on the platform), `pathname` the request path.
 */
export function isDemoPreviewPath(site: string | null, pathname: string): boolean {
  if (site) return isDemoStoreSlug(site) || /\/account(\/|$)/.test(pathname);
  return /^\/(de|fr|it|en)\/outlet(\/|$)/.test(pathname) || /^\/demo(\/|$)/.test(pathname);
}
