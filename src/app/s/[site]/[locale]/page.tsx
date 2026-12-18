import Image from "next/image";
import Link from "next/link";
import { HomeBanner } from "@/components/home-banner";
import { PlatformHero } from "@/components/platform-hero";
import { StableText } from "@/components/stable-text";
import { gridLabels, ProductGrid } from "@/components/product-grid";
import { getProductCards, itemLimit, moreHref } from "@/lib/catalog";
import { db } from "@/lib/db";
import { dictVariants, getDict, tr } from "@/lib/i18n";
import { parseLine, resolveLine, withLine } from "@/lib/lines";
import { storeLines } from "@/lib/store-lines";
import { storeHref } from "@/lib/store-link";
import { getBase, getStoreAndLocale, languageAlternates } from "@/lib/tenant";

export async function generateMetadata({ params }: PageProps<"/s/[site]/[locale]">) {
  const { site } = await params;
  return { alternates: await languageAlternates(site, "") };
}

export default async function StoreHome({ params, searchParams }: PageProps<"/s/[site]/[locale]">) {
  const { site, locale: rawLocale } = await params;
  const { n, line: lineParam } = await searchParams;
  const { store, locale } = await getStoreAndLocale(site, rawLocale);
  const base = await getBase();
  const d = getDict(locale);
  const limit = itemLimit(n);
  // The part of the store shown (Outlet by default, else the first with products); its links keep the asked one.
  const asked = parseLine(lineParam);
  const line = resolveLine(asked, await storeLines(store.id));
  const inLine = line ? { line } : {};
  // Brands are listed only when they have something to show.
  const withProducts = { products: { some: { status: "ACTIVE" as const } } };
  const bannerTitle = store.bannerEnabled ? tr(store.bannerTitle, locale) : "";
  const [{ cards, hasMore }, brands] = await Promise.all([
    getProductCards(store.id, locale, inLine, limit),
    // Only brands with a logo: the row is a logo wall, shown from two logos on.
    db.brand.findMany({
      where: { storeId: store.id, logoUrl: { not: null }, ...withProducts },
      orderBy: { position: "asc" },
    }),
  ]);

  return (
    <>
      <h1 className="sr-only">{store.name}</h1>
      {/* Off unless switched on in the store settings. */}
      {bannerTitle && (
        <HomeBanner
          eyebrow={tr(store.bannerEyebrow, locale)}
          title={bannerTitle}
          text={tr(store.bannerText, locale)}
          image={store.bannerImageUrl}
          // Its own link from the settings, else the product grid below.
          href={storeHref(tr(store.bannerHref, locale), base, locale) ?? "#selection"}
          cta={<StableText text={d.discover} variants={dictVariants("discover", store.locales)} />}
        />
      )}
      {store.slug === "demo" && (
        <PlatformHero
          locales={store.locales}
          locale={locale}
          home={`${base}/${locale}`}
          lines={await storeLines(store.id)}
        />
      )}

      {/* scroll-mt: the sticky header (two rows on phones) must not cover the heading after the jump. */}
      <section id="selection" aria-labelledby="selection-title" className="scroll-mt-32 md:scroll-mt-24">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 id="selection-title" className="min-w-0 section-title">
            {d.ourSelection}
          </h2>
          <Link
            href={withLine(`${base}/${locale}/products`, asked)}
            className="shrink-0 rounded text-sm font-semibold underline-offset-4 hover:text-accent hover:underline"
          >
            <span>{d.viewAll}</span>
          </Link>
        </div>
        {cards.length === 0 ? (
          <p className="text-muted">{d.noProducts}</p>
        ) : (
          <ProductGrid
            cards={cards}
            moreHref={hasMore ? withLine(moreHref(`${base}/${locale}`, limit), asked) : null}
            base={base}
            locale={locale}
            currency={store.currency}
            labels={gridLabels(d, store.locales)}
            preloadFirst
          />
        )}
      </section>

      {brands.length >= 2 && (
        <section aria-labelledby="brands" className="mt-8 md:mt-12">
          <h2 id="brands" className="mb-4 section-title">
            {d.brands}
          </h2>
          {/* One row of logos: grey until hovered or focused. Phones scroll sideways; from md up to 6 in the row. */}
          <ul className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 md:mx-0 md:grid md:grid-cols-6 md:overflow-visible md:px-0">
            {brands.map((b) => (
              <li key={b.id} className="w-36 shrink-0 snap-start md:w-auto">
                <Link
                  href={`${base}/${locale}/brands/${b.slug}`}
                  className="group flex h-20 items-center justify-center rounded-lg border border-divider bg-background px-4"
                >
                  <span className="relative h-10 w-full">
                    <Image
                      src={b.logoUrl!}
                      alt={b.name}
                      fill
                      sizes="160px"
                      className="object-contain grayscale transition-[filter] duration-200 group-hover:grayscale-0 group-focus-visible:grayscale-0 motion-reduce:transition-none"
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
