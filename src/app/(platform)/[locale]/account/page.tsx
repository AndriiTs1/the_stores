import { notFound } from "next/navigation";
import { AccountScreen } from "@/components/account-screen";
import { getDict, isLocale } from "@/lib/i18n";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ mode?: string | string[] }>;
};

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return {
    title: getDict(locale).account,
    robots: { index: false },
  };
}

/**
 * The customer's account on the platform (ADR-INDEX-022): the same screen as a store's /account — sign-in, personal
 * details behind the session guard, SIGN OUT. Legal information stays in the account panel and the footer.
 */
export default async function PlatformAccountPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();

  return (
    <main className="mx-auto flex w-full flex-1 flex-col px-4 pt-6 pb-8 sm:px-6 sm:pt-8 md:p-0">
      <AccountScreen
        locale={locale}
        base=""
        returnTo={`/${locale}/account`}
        mode={(await searchParams).mode}
      />
    </main>
  );
}
