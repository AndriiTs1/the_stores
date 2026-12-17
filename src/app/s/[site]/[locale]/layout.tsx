import { StorefrontMain } from "@/components/storefront-main";
import { StorefrontFooter } from "@/components/storefront-footer";
import type { Metadata, Viewport } from "next";
import { StorefrontLink as Link } from "@/components/storefront-navigation";
import { Suspense } from "react";
import "../../../globals.css";
import { fontVariables } from "../../../fonts";
import { AccountContent } from "@/components/account-content";
import { AccountPanelEntry } from "@/components/account-panel-entry";
import { AccountSessionSync } from "@/components/account-session-guard";
import { getAccountView } from "@/lib/account-panel-state";
import { DemoModeBar } from "@/components/demo-mode-bar";
import { isDemoStoreSlug } from "@/lib/demo-mode";
import {
  AccountControllerProvider,
  AccountHeaderButton,
} from "@/components/account-controller";
import { MAIN_ID } from "@/components/account-panel";
import { CartButton, CartCountProvider } from "@/components/cart-count";
import { FocusOnNavigate } from "@/components/focus-on-navigate";
import { HeaderHeight } from "@/components/header-height";
import { ResponsiveHeader } from "@/components/responsive-header";
import { HomeLink } from "@/components/home-link";
import { LineSwitcher } from "@/components/line-switcher";
import { StorefrontBottomBar } from "@/components/storefront-bottom-bar";
import { StorefrontNavigationProvider } from "@/components/storefront-navigation";
import { LanguageButtons, LanguageButtonsFallback, LanguageDropdown } from "@/components/language-picker";
import { SearchForm } from "@/components/search-form";
import { SellHeaderLink } from "@/components/sell-link";
import { StableText } from "@/components/stable-text";
import { StoreNav, type NavItem } from "@/components/store-nav";
import { WishlistHeaderLink, WishlistProvider } from "@/components/wishlist";
import { getCartCount } from "@/lib/cart";
import { storeLines } from "@/lib/store-lines";
import { db } from "@/lib/db";
import { dictVariants, getDict, tr, trVariants } from "@/lib/i18n";
import { STORE_PAGES } from "@/lib/store-pages";
import { storeHref } from "@/lib/store-link";
import { getBase, getStore, getStoreAndLocale, requestOrigin, storeOpenGraph } from "@/lib/tenant";

export async function generateMetadata({ params }: LayoutProps<"/s/[site]/[locale]">): Promise<Metadata> {
  const { site, locale } = await params;
  const store = await getStore(site);
  return {
    metadataBase: await requestOrigin(),
    title: { default: store.name, template: `%s · ${store.name}` },
    description: tr(store.bannerText, locale) || undefined,
    // Link previews: the image is opengraph-image.tsx next to this layout (a product page has its own).
    openGraph: storeOpenGraph(store, locale),
    twitter: { card: "summary_large_image" },
  };
}

// Content may extend under the iPhone home indicator; the bottom bar pads itself with safe-area-inset-bottom.
export const viewport: Viewport = { viewportFit: "cover" };

// Root layout of the storefront: <html lang> is the page language.
export default async function StorefrontLayout({ children, params }: LayoutProps<"/s/[site]/[locale]">) {
  const { site, locale: rawLocale } = await params;
  const { store, locale } = await getStoreAndLocale(site, rawLocale);
  const base = await getBase();
  const d = getDict(locale);
  const [count, collections, lines, accountView] = await Promise.all([
    getCartCount(store.id),
    db.collection.findMany({ where: { storeId: store.id, inNav: true }, orderBy: { position: "asc" } }),
    storeLines(store.id),
    getAccountView(), // one session read, shared with the account panel (cached per request)
  ]);
  const lineLabels = { OUTLET: d.lineOutlet, NEW: d.lineNew, PRELOVED: d.lineSecondStory };
  const announcement = tr(store.announcement, locale);
  const announcementHref = storeHref(store.announcementHref, base, locale);
  // Labels keep the width of their longest translation: switching the language moves nothing in the header.
  const nav: NavItem[] = collections.map((c) => ({
    href: `${base}/${locale}/collections/${c.slug}`,
    label: <StableText text={tr(c.name, locale)} variants={trVariants(c.name, store.locales)} />,
  }));

  return (
    <html
      lang={locale}
      className={`${fontVariables} h-full antialiased`}
      // Browser translators (e.g. Google Translate) rewrite lang/class on <html>; only this element's attributes.
      suppressHydrationWarning
    >
      {/* Phones: room for the bottom bar (56px + safe area) so nothing hides under it. */}
      <body className="flex min-h-full flex-col pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0">
        <DemoModeBar locale={locale} demoStore={isDemoStoreSlug(store.slug)} />
        <StorefrontNavigationProvider>
          <CartCountProvider count={count}>
            <WishlistProvider storeSlug={store.slug}>
              <AccountControllerProvider
                base={base}
                title={d.account}
                closeLabel={d.close}
                content={
                  <>
                    <AccountPanelEntry base={base} locale={locale} />
                    <AccountContent
                      locales={store.locales}
                      locale={locale}
                      base={base}
                      d={d}
                      heading="h3"
                    />
                  </>
                }
              >
              {/* Scrolls away with the page; only the header below sticks. */}
              {/* The store's message (settings); none → no bar. */}
              {store.slug !== "demo" && (
                <div className="bg-foreground text-background [--ring:#fff]">
                  <div className="container-page flex min-h-8 items-center justify-between gap-3 py-2 text-xs font-medium tracking-wide">
                    <nav
                      aria-label="THE STORES"
                      className="flex items-center gap-3"
                    >
                      <Link
                        href={`/s/demo/${locale}`}
                        className="group inline-flex min-h-6 items-center gap-1.5 rounded font-display font-semibold tracking-wide no-underline transition-opacity hover:opacity-75 hover:no-underline"
                      >
                        <svg
                          aria-hidden="true"
                          width="14"
                          height="14"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:-translate-x-0.5"
                        >
                          <path d="m15 18-6-6 6-6" />
                        </svg>
                        THE STORES
                      </Link>
                      <span
                        aria-hidden="true"
                        className="h-3 w-px bg-current opacity-25"
                      />
                      <Link
                        href={`/${locale}/outlet`}
                        className="group inline-flex min-h-6 items-center gap-1.5 rounded font-normal no-underline opacity-75 transition-opacity hover:opacity-100 hover:no-underline"
                      >
                        Outlet
                        <svg
                          aria-hidden="true"
                          width="12"
                          height="12"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:translate-x-0.5"
                        >
                          <path d="m9 18 6-6-6-6" />
                        </svg>
                      </Link>
                    </nav>
                    <div className="hidden md:block">
                      <Suspense fallback={<LanguageButtonsFallback locales={store.locales} current={locale} base={base} appearance="dark" />}>
                        <LanguageButtons locales={store.locales} current={locale} base={base} appearance="dark" />
                      </Suspense>
                    </div>
                  </div>
                </div>
              )}
              {announcement && (
                // White keyboard focus here: the grey outline would be too faint on black.
                <div className="bg-foreground px-4 py-2 text-center text-xs font-medium tracking-wide text-background [--ring:#fff]">
                  {announcementHref ? (
                    <Link href={announcementHref} className="rounded underline-offset-2 hover:underline">
                      {announcement}
                    </Link>
                  ) : (
                    announcement
                  )}
                </div>
              )}
              {/* Phone: logo and cart, the search on a second row (navigation is the bottom bar). From md the navigation
                  and languages join the first row; from lg the search too. The 1px bottom line is an inset shadow. */}
              <header className="sticky top-0 z-40 bg-background shadow-[inset_0_-1px_0_var(--line)]">
                <div className="container-page flex flex-wrap items-center gap-x-3 gap-y-2 py-2 md:grid md:grid-cols-2 xl:flex xl:h-[72px] xl:flex-nowrap xl:gap-x-6 xl:py-0" data-tablet-header={store.slug === "demo" ? "true" : undefined}>
                  {/* Never truncated: shrinks by breakpoint and wraps to at most two lines on small phones. As wide as
                      the name (the focus ring hugs it); the cart is pushed right by its group's ml-auto. */}
                  <ResponsiveHeader
                    demo={store.slug === "demo"}
                    logo={
<HomeLink
                    href={`${base}/${locale}`}
                    translate="no"
                    className="min-w-0 break-words md:col-start-1 md:row-start-1 md:justify-self-start md:whitespace-nowrap rounded font-display text-base font-bold uppercase leading-tight tracking-tight sm:text-lg lg:text-xl xl:shrink-0"
                  >
                    {store.name}
                  </HomeLink>
                    }
                    actions={
<div className="ml-auto flex shrink-0 items-center gap-2 md:col-span-2 md:col-start-1 md:row-start-1 md:justify-self-end xl:order-3 xl:ml-0">
                    {/* From md the languages sit here; on phones they are on the account screen. */}
                    {store.slug === "demo" && (
                      <div className="hidden lg:block">
                        <Suspense fallback={<LanguageButtonsFallback locales={store.locales} current={locale} base={base} />}>
                          <LanguageButtons locales={store.locales} current={locale} base={base} />
                        </Suspense>
                      </div>
                    )}
                    {store.slug === "demo" && (
                      <div className="hidden md:max-lg:block">
                        <Suspense fallback={
                          <span className="inline-flex h-11 w-[72px] items-center justify-center text-sm font-bold uppercase text-accent">
                            {locale}
                          </span>
                        }>
                          <LanguageDropdown
                            locales={store.locales}
                            current={locale}
                            base={base}
                            label={d.language}
                          />
                        </Suspense>
                      </div>
                    )}
                    {store.slug === "demo" && (
                      <SellHeaderLink
                        href={`${base}/${locale}/sell`}
                        label={<StableText text={d.sell} variants={dictVariants("sell", store.locales)} />}
                        ariaLabel={d.sellLabel}
                      />
                    )}
                    {store.slug === "demo" && (
                      <AccountHeaderButton
                        label={d.account}
                        href={`${base}/${locale}/account`}
                      />
                    )}
                    <WishlistHeaderLink
                      href={`${base}/${locale}/wishlist`}
                      labels={{ wishlist: d.wishlist, count: d.wishlistLabel }}
                      className="hidden md:inline-flex"
                    />
                    <CartButton
                      href={`${base}/${locale}/cart`}
                      locale={locale}
                      labels={{ one: d.cartLabelOne, other: d.cartLabelOther }}
                    />
                  </div>
                    }
                    search={
<SearchForm
                    action={`${base}/${locale}/search`}
                    labels={{ placeholder: d.searchPlaceholder, submit: d.navSearch }}
                    className={`order-last w-full md:col-start-1 md:row-start-2 md:w-full md:min-w-0 ${store.slug === "demo" ? "md:max-lg:col-span-2" : ""} xl:order-2 xl:ml-auto xl:min-w-0 xl:flex-1 xl:max-w-sm`}
                  />
                    }
                    navigation={
<StoreNav
                    items={nav}
                    label={d.mainNav}
                    className={`hidden shrink-0 gap-4 md:col-start-2 md:row-start-2 md:grid md:w-full md:grid-cols-4 md:justify-items-center ${store.slug === "demo" ? "md:max-lg:col-span-2 md:max-lg:col-start-1 md:max-lg:row-start-3 md:max-lg:gap-0" : ""} xl:order-1 xl:flex xl:w-auto xl:flex-none xl:justify-start xl:gap-5`}
                    // Current item: dark text with a 2px underline in its own colour (red for Sale); hover a thin one.
                    // Every item is semibold already, so marking one never changes its width. The underline is set on
                    // the label's spans too (**:): a translated label is an inline grid (StableText), which a link's
                    // underline doesn't reach.
                    linkClassName="rounded text-sm font-semibold decoration-2 underline-offset-[6px] **:decoration-2 **:underline-offset-[6px] aria-[current=page]:underline aria-[current=page]:**:underline not-aria-[current=page]:hover:underline not-aria-[current=page]:hover:decoration-1 not-aria-[current=page]:hover:**:underline not-aria-[current=page]:hover:**:decoration-1"
                  />
                    }
                  />
                </div>
              </header>
              <HeaderHeight />
              {/* Outlet · Neu · Second Story: under the search on phones, under the header above the title from md. */}
              <Suspense>
                <LineSwitcher
                  tabs={lines.map((id) => ({ id, label: lineLabels[id] }))}
                  home={`${base}/${locale}`}
                  label={d.lines}
                />
              </Suspense>

              {/* tabIndex -1: after leaving the account panel by a link, focus starts here on the new page. */}
              {/* Bottom padding = the gap between home page sections (32px phones, 48px from md); the footer adds none. */}
              <StorefrontMain id={MAIN_ID} base={base} locale={locale}>
                {children}
              </StorefrontMain>

              {/* Phones: only the copyright line (the information pages are in the account panel). */}
              <StorefrontFooter
                base={base}
                locale={locale}
                accountLegalLinks={
                  <>
                    <Link
                      href={`${base}/${locale}/info/agb`}
                      className="underline underline-offset-4 hover:text-accent"
                    >
                      {d.pageTerms}
                    </Link>
                    <span aria-hidden="true">·</span>
                    <Link
                      href={`${base}/${locale}/info/datenschutz`}
                      className="underline underline-offset-4 hover:text-accent"
                    >
                      {d.pagePrivacy}
                    </Link>
                  </>
                }
              >
                <div className="container-page hidden gap-8 border-b border-line py-8 text-sm md:grid md:grid-cols-2 lg:grid-cols-4">
                  {(["service", "legal"] as const).map((group) => (
                    <nav key={group} aria-label={group === "service" ? d.footerService : d.footerLegal}>
                      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
                        {group === "service" ? d.footerService : d.footerLegal}
                      </h2>
                      <ul className="space-y-2">
                        {STORE_PAGES.filter((p) => p.group === group).map((p) => (
                          <li key={p.slug}>
                            <Link href={`${base}/${locale}/info/${p.slug}`} className="hover:text-accent">
                              {d[p.title]}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </nav>
                  ))}
                </div>
                <p className="container-page py-6 text-xs text-muted">
                  © {new Date().getFullYear()} <span className="uppercase">{store.name}</span>
                </p>
              </StorefrontFooter>

              <FocusOnNavigate />
              {/* A sign-out elsewhere, the back/forward cache, a return to the tab: no stale personal data. */}
              <AccountSessionSync state={accountView.state} binding={accountView.binding} />
              <StorefrontBottomBar
                base={base}
                locale={locale}
                labels={{
                  start: d.navHome,
                  categories: d.categories,
                  sell: d.sell,
                  sellLabel: d.sellLabel,
                  wishlist: d.wishlist,
                  wishlistLabel: d.wishlistLabel,
                  account: d.account,
                  close: d.close,
                }}
              />
              </AccountControllerProvider>
            </WishlistProvider>
          </CartCountProvider>
        </StorefrontNavigationProvider>
      </body>
    </html>
  );
}
