import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { OutletStoreCard } from "@/components/outlet-store-card";
import { hasDemoAccess } from "@/lib/demo-access";

const messages = {
  de: "Derzeit sind keine Outlet-Shops veröffentlicht.",
  fr: "Aucune boutique Outlet publiée pour le moment.",
  it: "Al momento non ci sono negozi Outlet pubblicati.",
  en: "No Outlet stores are published at the moment.",
};

const previewLabels = {
  de: {
    heading: "Shops entdecken",
    notice: "Lokale Designvorschau – keine Partnerliste.",
    demoNotice: "Demo-Modus – keine Partnerliste.",
    demo: "Demo-Shop",
    sample: "Designbeispiel",
    action: "Shop entdecken",
  },
  fr: {
    heading: "Découvrir les boutiques",
    notice: "Aperçu local – aucune liste de partenaires.",
    demoNotice: "Mode démo – aucune liste de partenaires.",
    demo: "Boutique démo",
    sample: "Exemple de design",
    action: "Découvrir la boutique",
  },
  it: {
    heading: "Esplora i negozi",
    notice: "Anteprima locale – non è un elenco di partner.",
    demoNotice: "Modalità demo – non è un elenco di partner.",
    demo: "Negozio demo",
    sample: "Esempio di design",
    action: "Esplora il negozio",
  },
  en: {
    heading: "Explore stores",
    notice: "Local design preview – not a partner directory.",
    demoNotice: "Demo mode – not a partner directory.",
    demo: "Demo store",
    sample: "Design sample",
    action: "Explore store",
  },
};

export default async function OutletStores({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!isLocale(locale)) notFound();

  const localPreview =
    process.env.NODE_ENV === "development" &&
    !process.env.VERCEL_ENV;
  // A signed demo session (lib/demo-mode.ts) sees the same design preview on the hosted site.
  const demoPreview = !localPreview && (await hasDemoAccess());

  if (localPreview || demoPreview) {
    const t = previewLabels[locale];

    return (
      <section aria-label={t.heading}>
        <p className="mb-4 text-xs text-neutral-500">
          {demoPreview ? t.demoNotice : t.notice}
        </p>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 xl:gap-4">
          <OutletStoreCard
            store={{
              name: "AVENUE",
              description: t.demo,
              href: `/s/avenue/${locale}`,
            }}
            actionLabel={t.action}
            preview
          />

          {[
            "ATELIER",
            "STUDIO",
            "MAISON",
            "ESSENTIAL",
            "FORM",
            "MONO",
            "MODERN",
            "SIGNATURE",
            "ÉDITION",
            "ORIGIN",
            "COLLECTION",
          ].map((name) => (
            <OutletStoreCard
              key={name}
              store={{
                name,
                description: t.sample,
              }}
              actionLabel={t.action}
            />
          ))}
        </div>
      </section>
    );
  }

  return (
    <p className="rounded-lg border border-line px-6 py-12 text-center text-sm text-muted">
      {messages[locale]}
    </p>
  );
}
