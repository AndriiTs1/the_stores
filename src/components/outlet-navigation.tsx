"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const labels = {
  de: ["Shops", "Kategorien", "Sonderangebote"],
  fr: ["Boutiques", "Catégories", "Offres spéciales"],
  it: ["Negozi", "Categorie", "Offerte speciali"],
  en: ["Stores", "Categories", "Special Offers"],
} as const;

const sections = ["", "/categories", "/offers"] as const;

export function OutletNavigation({
  locale,
}: {
  locale: keyof typeof labels;
}) {
  const pathname = usePathname();
  const base = `/${locale}/outlet`;

  return (
    <nav
      aria-label="Outlet"
      className="w-full border-b border-line"
    >
      <ul className="grid grid-cols-3 gap-2 sm:flex sm:gap-8 md:gap-10">
        {sections.map((section, index) => {
          const href = `${base}${section}`;
          const active = section
            ? pathname === href || pathname.startsWith(`${href}/`)
            : pathname === base || pathname === `${base}/`;

          return (
            <li key={section} className="min-w-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-12 items-center justify-center border-b-2 px-1 py-3 text-center text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-950 sm:px-2 sm:text-sm md:text-base ${
                  active
                    ? "border-[#D6092F] font-semibold text-neutral-950"
                    : "border-transparent font-medium text-neutral-500 hover:text-neutral-950"
                }`}
              >
                {labels[locale][index]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
