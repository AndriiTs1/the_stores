import { StorefrontBottomBar } from "@/components/storefront-bottom-bar";
import { AccountControllerProvider, AccountHeaderButton } from "@/components/account-controller";
import { AccountContent } from "@/components/account-content";
import { AccountPanelEntry } from "@/components/account-panel-entry";
import { AccountSessionSync } from "@/components/account-session-guard";
import { ResponsiveHeader } from "@/components/responsive-header";
import { SellHeaderLink } from "@/components/sell-link";
import { StableText } from "@/components/stable-text";
import { WishlistHeaderLink } from "@/components/wishlist";
import { getAccountView } from "@/lib/account-panel-state";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import "../../globals.css";
import { fontVariables } from "../../fonts";
import { CurrentYear } from "@/components/current-year";
import { LanguageButtons, LanguageButtonsFallback, LanguageDropdown } from "@/components/language-picker";
import { dictVariants, getDict, isLocale, SUPPORTED_LOCALES } from "@/lib/i18n";
import { getPlatformDict } from "@/lib/i18n-platform";
import { PLATFORM_NAME, platformUrl } from "@/lib/platform";

export const viewport: Viewport = { viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: platformUrl(),
  title: { default: PLATFORM_NAME, template: `%s · ${PLATFORM_NAME}` },
};

// The platform's legal pages, one per language; any other first segment is a 404.
// /<locale> itself has no page: the proxy redirects it to the default store.
export const dynamicParams = false;
export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}

const locales = [...SUPPORTED_LOCALES];

// Root layout of the platform's own pages: <html lang> is the page language.
export default async function PlatformLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getPlatformDict(locale);
  const d = getDict(locale);
  // Per request (the account panel and the tab guard show this request's session), never prerendered.
  await connection();
  // The request's session for the account panel and the tab guard (one cached read, account-panel-state.ts).
  const accountView = await getAccountView();

  return (
    <html
      lang={locale}
      className={`${fontVariables} h-full antialiased`}
      // Browser translators (e.g. Google Translate) rewrite lang/class on <html>; only this element's attributes.
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0">
        <AccountControllerProvider
          base=""
          title={d.account}
          closeLabel={d.close}
          content={
            <>
              {/* Sign-in, My account and SIGN OUT: the same entry as in every store (Stage 3.8). */}
              <AccountPanelEntry base="" locale={locale} />
              <AccountContent
                locales={locales}
                locale={locale}
                base=""
                d={d}
                heading="h3"
                scope="platform"
              />
            </>
          }
        >
        {/* The customer header of the platform home (the default store) for every platform page: logo, languages,
            Sell, Account, the shared wishlist. No cart yet: the platform cart is planned (ADR-INDEX-023). */}
        <ResponsiveHeader
          demo
          logo={
            <Link
              href="/"
              translate="no"
              className="min-w-0 break-words md:col-start-1 md:row-start-1 md:justify-self-start md:whitespace-nowrap rounded brand-logo xl:shrink-0"
            >
              {PLATFORM_NAME}
            </Link>
          }
          actions={
            <div className="ml-auto flex shrink-0 items-center gap-2 md:col-span-2 md:col-start-1 md:row-start-1 md:justify-self-end xl:order-3 xl:ml-0">
              <nav aria-label={t.language} className="hidden lg:block">
                <Suspense fallback={<LanguageButtonsFallback locales={locales} current={locale} base="" />}>
                  <LanguageButtons locales={locales} current={locale} base="" />
                </Suspense>
              </nav>
              <div className="hidden md:max-lg:block">
                <Suspense fallback={
                  <span className="inline-flex h-11 w-[72px] items-center justify-center text-sm font-bold uppercase text-accent">
                    {locale}
                  </span>
                }>
                  <LanguageDropdown locales={locales} current={locale} base="" label={d.language} />
                </Suspense>
              </div>
              <SellHeaderLink
                href={`/${locale}/sell`}
                label={<StableText text={d.sell} variants={dictVariants("sell", locales)} />}
                ariaLabel={d.sellLabel}
              />
              <AccountHeaderButton label={d.account} href={`/${locale}/account`} />
              <WishlistHeaderLink
                href={`/${locale}/wishlist`}
                locale={locale}
                labels={{ wishlist: d.wishlist, count: d.wishlistLabel }}
                className="hidden md:inline-flex"
              />
            </div>
          }
          search={null}
          navigation={null}
        />
        {children}
        <footer className="hidden border-t border-line md:block">
          {/* Mobile legal links are available on the account page. */}
          <div className="container-page flex flex-col gap-3 py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <span className="hidden md:inline">
              © <CurrentYear fallback={new Date().getFullYear()} /> {PLATFORM_NAME}
            </span>
            <nav className="flex flex-col gap-2 sm:flex-row sm:gap-4">
              <Link href={`/${locale}/impressum`} className="hover:text-foreground">
                {t.impressum}
              </Link>
              <Link href={`/${locale}/datenschutz`} className="hover:text-foreground">
                {t.privacy}
              </Link>
            </nav>
          </div>
        </footer>
        {/* A sign-out elsewhere, the back/forward cache, a return to the tab: no stale personal data. */}
        <AccountSessionSync state={accountView.state} binding={accountView.binding} />
        <StorefrontBottomBar
          scope="platform"
          base=""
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
      </body>
    </html>
  );
}
