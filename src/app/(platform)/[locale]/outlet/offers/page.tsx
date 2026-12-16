import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";

const messages = {
  de: "Derzeit sind keine Sonderangebote verfügbar.",
  fr: "Aucune offre spéciale disponible pour le moment.",
  it: "Al momento non ci sono offerte speciali disponibili.",
  en: "No special offers are available at the moment.",
};

export default async function OutletOffers({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!isLocale(locale)) notFound();

  return (
    <p className="rounded-lg border border-line px-6 py-12 text-center text-sm text-muted">
      {messages[locale]}
    </p>
  );
}
