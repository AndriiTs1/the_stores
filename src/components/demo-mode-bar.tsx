import Link from "next/link";
import { hasDemoAccess } from "@/lib/demo-access";

const labels: Record<string, { text: string; pages: string }> = {
  de: { text: "Demo-Modus · nur Vorschau", pages: "Demo-Seiten" },
  fr: { text: "Mode démo · aperçu uniquement", pages: "Pages démo" },
  it: { text: "Modalità demo · solo anteprima", pages: "Pagine demo" },
  en: { text: "Demo mode · preview only", pages: "Demo pages" },
};

/** Marks every page of a signed demo session (lib/demo-mode.ts); renders nothing for visitors. */
export async function DemoModeBar({ locale }: { locale: string }) {
  if (!(await hasDemoAccess())) return null;
  const t = labels[locale] ?? labels.de;

  return (
    <div className="flex min-h-8 items-center justify-center gap-3 bg-amber-300 px-4 text-xs font-semibold text-neutral-950">
      <span>{t.text}</span>
      <Link href="/demo" prefetch={false} className="inline-flex min-h-8 items-center underline underline-offset-2">
        {t.pages}
      </Link>
    </div>
  );
}
