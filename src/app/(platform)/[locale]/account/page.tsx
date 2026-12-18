import Link from "next/link";
import { notFound } from "next/navigation";
import { getDict, isLocale } from "@/lib/i18n";
import { getPlatformDict } from "@/lib/i18n-platform";

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return {
    title: getDict(locale).account,
    robots: { index: false },
  };
}

export default async function PlatformAccountPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  const d = getDict(locale);
  const t = getPlatformDict(locale);

  return (
    <main className="container-page flex-1 py-6 md:py-10">
      <div className="mx-auto max-w-xl">
        <h1 className="page-title">
          {d.account}
        </h1>

        <nav className="mt-6 divide-y divide-line border-y border-line">
          <Link
            href={`/${locale}/impressum`}
            className="flex min-h-12 items-center py-3 text-sm hover:text-foreground"
          >
            {t.impressum}
          </Link>
          <Link
            href={`/${locale}/datenschutz`}
            className="flex min-h-12 items-center py-3 text-sm hover:text-foreground"
          >
            {t.privacy}
          </Link>
        </nav>
      </div>
    </main>
  );
}
