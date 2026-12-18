import Link from "next/link";
import type { Dict } from "@/lib/i18n";

export function SellContent({
  d,
  homeHref,
  backLabel,
}: {
  d: Dict;
  homeHref: string;
  backLabel: string;
}) {
  return (
    <div className="mx-auto max-w-xl py-10 text-center sm:py-16">
      <h1 className="page-title">{d.sellTitle}</h1>
      <p className="mt-3 text-muted">{d.sellText}</p>
      <Link href={homeHref} className="btn btn-accent mt-8">
        {backLabel}
      </Link>
    </div>
  );
}
