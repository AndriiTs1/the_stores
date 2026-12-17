import Link from "next/link";
import { hasDemoAccess, hasDemoSession } from "@/lib/demo-access";
import { PUBLIC_DESIGN_PREVIEW } from "@/lib/demo-mode";

const labels: Record<string, { text: string; store: string; pages: string }> = {
  de: { text: "Demo-Modus · nur Vorschau", store: "Demo-Shop · Vorschau ohne Bestellungen", pages: "Demo-Seiten" },
  fr: { text: "Mode démo · aperçu uniquement", store: "Boutique démo · aperçu sans commandes", pages: "Pages démo" },
  it: { text: "Modalità demo · solo anteprima", store: "Negozio demo · anteprima senza ordini", pages: "Pagine demo" },
  en: { text: "Demo mode · preview only", store: "Demo store · preview without orders", pages: "Demo pages" },
};

/**
 * Marks demo content (lib/demo-mode.ts): every page of a signed demo session; with the public design preview only
 * the demo storefronts, so the other pages look as on localhost. Renders nothing otherwise.
 */
export async function DemoModeBar({ locale, demoStore = false }: { locale: string; demoStore?: boolean }) {
  const session = await hasDemoSession();
  if (!session && !(demoStore && (await hasDemoAccess()))) return null;
  const t = labels[locale] ?? labels.de;

  return (
    <div className="flex min-h-8 items-center justify-center gap-3 bg-amber-300 px-4 text-xs font-semibold text-neutral-950">
      <span>{demoStore ? t.store : t.text}</span>
      <Link href="/demo" prefetch={false} className="inline-flex min-h-8 items-center underline underline-offset-2">
        {t.pages}
      </Link>
    </div>
  );
}
