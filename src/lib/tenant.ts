import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { db } from "./db";
import { hasDemoAccess } from "./demo-access";
import { DEMO_STORES, isDemoStoreSlug, type DemoStoreSlug } from "./demo-mode";
import { isLocale, ogLocale } from "./i18n";

/**
 * The proxy rewrites every tenant request to /s/<site>/...
 * <site> is either a store slug ("demo") or a full custom host ("shop.client-domain.ch").
 */
export const getStore = cache(async (site: string) => {
  const store = await findStore(site);
  if (!store) notFound();
  return store;
});

/**
 * The store a page of `site` would show, or null: the same rules as getStore (a store by slug or domain, a demo
 * storefront only with demo access and never to a server action), for readers that must skip an unknown store
 * instead of answering 404 (the shared wishlist, api/wishlist).
 */
export const findStore = cache(async (site: string) => {
  const key = decodeURIComponent(site).toLowerCase();
  const store = key.includes(".")
    ? (await db.domain.findUnique({ where: { host: key }, include: { store: true } }))?.store
    : await db.store.findUnique({ where: { slug: key } });
  if (store) return store;
  return isDemoStoreSlug(key) ? await getDemoStore(key) : null;
});

/**
 * A demo storefront (demo-mode.ts) for a signed demo session: the source store's row and catalog under the demo
 * branding. Read-only: server actions never get it, so no cart, order or admin write can reach the source store.
 */
async function getDemoStore(slug: DemoStoreSlug) {
  if (!(await hasDemoAccess()) || (await headers()).has("next-action")) return null;
  const { source, ...branding } = DEMO_STORES[slug];
  const base = await db.store.findUnique({ where: { slug: source } });
  return base && { ...base, ...branding, slug };
}

export type Store = Awaited<ReturnType<typeof getStore>>;

/**
 * Open Graph fields every store page shares. A page that sets its own openGraph replaces the layout's whole object,
 * so it spreads these in. og:title and og:description follow the page's title and description.
 */
export function storeOpenGraph(store: Store, locale: string) {
  return { siteName: store.name, locale: ogLocale(locale), type: "website" as const };
}

export async function getStoreAndLocale(site: string, locale: string) {
  const store = await getStore(site);
  if (!isLocale(locale) || !store.locales.includes(locale)) notFound();
  return { store, locale };
}

/**
 * URL prefix for links inside a store.
 * "" when the shop is served on its own (sub)domain, "/s/<slug>" when opened by path.
 */
export async function getBase() {
  return (await headers()).get("x-store-base") ?? "";
}

/** hreflang links for a storefront page: `path` is what follows the locale ("" for the catalog, "/cart", …). */
export async function languageAlternates(site: string, path: string) {
  const store = await getStore(site);
  const base = await getBase();
  const href = (l: string) => `${base}/${l}${path}`;
  return {
    languages: Object.fromEntries([
      ...store.locales.map((l) => [l, href(l)]),
      ["x-default", href(store.defaultLocale)],
    ]) as Record<string, string>,
  };
}

/** Absolute origin of the current request, for metadataBase. */
export async function requestOrigin() {
  const h = await headers();
  return new URL(`${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost"}`);
}
