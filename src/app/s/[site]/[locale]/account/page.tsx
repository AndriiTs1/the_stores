import { AccountScreen } from "@/components/account-screen";
import { getDict } from "@/lib/i18n";
import { getBase, getStoreAndLocale, languageAlternates } from "@/lib/tenant";

export async function generateMetadata({ params }: PageProps<"/s/[site]/[locale]/account">) {
  const { site, locale } = await params;
  return { title: getDict(locale).account, alternates: await languageAlternates(site, "/account") };
}

/** The account menu as a page (direct address); on phones the bottom bar opens it as a side panel instead. */
export default async function AccountPage({ params, searchParams }: PageProps<"/s/[site]/[locale]/account">) {
  const { site, locale: rawLocale } = await params;
  const { store, locale } = await getStoreAndLocale(site, rawLocale);
  const base = await getBase();

  return (
    <AccountScreen
      locale={locale}
      base={base}
      returnTo={`/s/${store.slug}/${locale}/account`}
      mode={(await searchParams)?.mode}
    />
  );
}
