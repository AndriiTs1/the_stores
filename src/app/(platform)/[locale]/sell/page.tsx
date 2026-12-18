import { SellContent } from "@/components/sell-content";
import { notFound } from "next/navigation";
import { getDict, isLocale } from "@/lib/i18n";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return {
    title: getDict(locale).sell,
    robots: { index: false },
  };
}

export default async function PlatformSellPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const d = getDict(locale);

  return (
    <main className="container-page flex-1">
      <SellContent
        d={d}
        homeHref={`/${locale}`}
        backLabel={d.navHome}
      />
    </main>
  );
}
