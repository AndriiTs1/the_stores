import { StorefrontBottomBar } from "@/components/storefront-bottom-bar";
import { AccountControllerProvider } from "@/components/account-controller";
import { AccountContent } from "@/components/account-content";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import "../../globals.css";
import { fontVariables } from "../../fonts";
import { CurrentYear } from "@/components/current-year";
import { LanguageButtons, LanguageButtonsFallback } from "@/components/language-picker";
import { getDict, isLocale, SUPPORTED_LOCALES } from "@/lib/i18n";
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
            <AccountContent
              locales={locales}
              locale={locale}
              base=""
              d={d}
              heading="h3"
              scope="platform"
            />
          }
        >
        <header className="h-14 shadow-[inset_0_-1px_0_var(--line)] md:h-[72px]">
          <div className="container-page flex h-full items-center justify-between gap-3">
            <Link href="/" className="rounded brand-logo">
              {PLATFORM_NAME}
            </Link>
            <nav aria-label={t.language}>
              <Suspense fallback={<LanguageButtonsFallback locales={locales} current={locale} base="" />}>
                <LanguageButtons locales={locales} current={locale} base="" />
              </Suspense>
            </nav>
          </div>
        </header>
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
