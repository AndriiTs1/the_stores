import { AccountSidebar } from "@/components/account-sidebar";
import { AccountEntryScreen } from "@/components/account-entry-screen";
import { AccountEntryWorkspace } from "@/components/account-entry-workspace";
import { AccountLoadError } from "@/components/account-load-error";
import { getCustomerProfile } from "@/lib/customer-profile-read-service";
import { AccountWorkspace } from "@/components/account-workspace";
import { AccountDetailsForm } from "@/components/account-details-form";
import { getDeliveryMarket } from "@/lib/delivery-market";
import { AccountContent } from "@/components/account-content";
import { getDict } from "@/lib/i18n";
import { getBase, getStoreAndLocale, languageAlternates } from "@/lib/tenant";

export async function generateMetadata({ params }: PageProps<"/s/[site]/[locale]/account">) {
  const { site, locale } = await params;
  return { title: getDict(locale).account, alternates: await languageAlternates(site, "/account") };
}

/** The account menu as a page (direct address); on phones the bottom bar opens it as a side panel instead. */
export default async function AccountPage({ params }: PageProps<"/s/[site]/[locale]/account">) {
  const { site, locale: rawLocale } = await params;
  const { store, locale } = await getStoreAndLocale(site, rawLocale);
  const base = await getBase();
  const d = getDict(locale);

  const profile = await getCustomerProfile().catch(() => {
    console.error("Customer profile loading failed");

    return {
      ok: false,
      code: "LOAD_FAILED",
    } as const;
  });

  if (!profile.ok && profile.code === "UNAUTHORIZED") {
    return (
      <AccountEntryScreen
        locale={locale}
        returnTo={`/s/${store.slug}/${locale}/account`}
        base={base}
      />
    );
  }

  if (!profile.ok && profile.code === "EMAIL_NOT_VERIFIED") {
    const verification = {
      de: {
        title: "E-Mail-Adresse bestätigen",
        description: "Bestätigen Sie Ihre E-Mail-Adresse, um auf Ihr Konto zuzugreifen.",
      },
      fr: {
        title: "Confirmez votre adresse e-mail",
        description: "Confirmez votre adresse e-mail pour accéder à votre compte.",
      },
      it: {
        title: "Conferma il tuo indirizzo e-mail",
        description: "Conferma il tuo indirizzo e-mail per accedere al tuo account.",
      },
      en: {
        title: "Verify your email address",
        description: "Verify your email address to access your account.",
      },
    }[locale];

    return (
      <AccountEntryWorkspace>
        <section
          aria-labelledby="account-verification-title"
          className="space-y-3 text-center"
        >
          <h1
            id="account-verification-title"
            className="text-2xl font-semibold leading-tight"
          >
            {verification.title}
          </h1>
          <p className="text-sm leading-relaxed text-muted">
            {verification.description}
          </p>
        </section>
      </AccountEntryWorkspace>
    );
  }

  if (!profile.ok) {
    return (
      <AccountEntryWorkspace>
        <AccountLoadError locale={locale} />
      </AccountEntryWorkspace>
    );
  }

  const details = {
    de: {
      title: "Persönliche Daten",
      contact: "Kontaktinformationen",
    },
    fr: {
      title: "Informations personnelles",
      contact: "Coordonnées",
    },
    it: {
      title: "Dati personali",
      contact: "Informazioni di contatto",
    },
    en: {
      title: "Personal details",
      contact: "Personal information",
    },
  }[locale];

  return (
    <div className="mx-auto w-full max-w-[1200px] md:flex md:flex-1 md:flex-col md:max-w-none">
      <h1 className="mb-2 text-2xl font-black tracking-tight sm:text-3xl md:hidden">{d.account}</h1>
      <div className="md:hidden">
        <AccountContent locales={store.locales} locale={locale} base={base} d={d} heading="h2" fallbackPath="/account" />
      </div>
      <div className="hidden min-w-0 md:grid md:flex-1 md:grid-cols-[272px_minmax(0,1fr)]">
        <aside className="min-w-0 self-stretch border-r border-line bg-[#f5f5f4] px-5 py-8">
          <h1 className="mb-6 text-[22px] font-bold tracking-tight">
            {d.account}
          </h1>
          <AccountSidebar locale={locale} label={d.account} />
        </aside>
        <AccountWorkspace>
          <header className="mx-auto mb-6 w-full max-w-[840px] space-y-1">
            <h2 className="text-2xl font-bold tracking-tight">
              {details.title}
            </h2>
          </header>
        <AccountDetailsForm
          locale={locale}
          countries={getDeliveryMarket(locale).all.map(
            (country) => ({ ...country, available: true })
          )}
          canSave
          initialValues={profile.values}
          previewNote=""
          labels={{
            contact: details.contact,
            salutation: d.checkoutSalutation,
            salutationMr: d.checkoutSalutationMr,
            salutationMs: d.checkoutSalutationMs,
            addressDetails: d.checkoutAddressDetails,
            shipping: {
              de: "Adresse",
              fr: "Adresse",
              it: "Indirizzo",
              en: "Address",
            }[locale],
            email: d.email,
            phone: d.checkoutPhoneOptional,
            name: d.name,
            address: d.address,
            zip: d.zip,
            city: d.city,
            country: d.country,
          }}
        />
        </AccountWorkspace>
      </div>
    </div>
  );
}
