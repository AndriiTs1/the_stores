import { SellContent } from "@/components/sell-content";
import { getDict } from "@/lib/i18n";
import { getBase, getStoreAndLocale } from "@/lib/tenant";

export async function generateMetadata({ params }: PageProps<"/s/[site]/[locale]/sell">) {
  const { locale } = await params;
  return { title: getDict(locale).sell, robots: { index: false } }; // a placeholder, nothing to find yet
}

/** "Sell": announced in the bottom bar and the header, not built yet. Only says so; collects nothing. */
export default async function SellPage({ params }: PageProps<"/s/[site]/[locale]/sell">) {
  const { site, locale: rawLocale } = await params;
  const { locale } = await getStoreAndLocale(site, rawLocale);
  const base = await getBase();
  const d = getDict(locale);
  return (
    <SellContent
      d={d}
      homeHref={`${base}/${locale}`}
      backLabel={d.backToShop}
    />
  );
}
