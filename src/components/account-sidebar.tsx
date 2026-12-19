"use client";

import {
  User,
  Package,
  Heart,
  ShoppingBag,
  TShirt,
  Sparkle,
  Gear,
  SignOut,
} from "@phosphor-icons/react";
import { AccountSignOutButton } from "@/components/account-sign-out";

const labels = {
  de: [
    "Persönliche Daten",
    "Meine Bestellungen",
    "Meine Favoriten",
    "Warenkorb",
    "Virtuelle Anprobe",
    "Meine Looks",
    "Einstellungen",
  ],
  fr: [
    "Informations personnelles",
    "Mes commandes",
    "Mes favoris",
    "Panier",
    "Cabine d’essayage virtuelle",
    "Mes looks",
    "Paramètres",
  ],
  it: [
    "Dati personali",
    "I miei ordini",
    "I miei preferiti",
    "Carrello",
    "Camerino virtuale",
    "I miei look",
    "Impostazioni",
  ],
  en: [
    "Personal details",
    "My orders",
    "My favorites",
    "Shopping bag",
    "Virtual Fitting Room",
    "My looks",
    "Settings",
  ],
} as const;

const icons = [
  User,
  Package,
  Heart,
  ShoppingBag,
  TShirt,
  Sparkle,
  Gear,
] as const;

const groupLabels = {
  de: ["Profil", "Einkaufen", "Persönliches Styling"],
  fr: ["Profil", "Achats", "Style personnel"],
  it: ["Profilo", "Acquisti", "Stile personale"],
  en: ["Profile", "Shopping", "Personal styling"],
} as const;

const groups = [
  { heading: 0, items: [0] },
  { heading: 1, items: [1, 2, 3] },
  { heading: 2, items: [4, 5] },
  { heading: null, items: [6] },
] as const;

export function AccountSidebar({
  locale,
  label,
  signOutTo,
}: {
  locale: keyof typeof labels;
  label: string;
  /** Where a confirmed sign-out leads; the last item of the menu, in its own group (Stage 3.8). */
  signOutTo?: string;
}) {
  return (
    <nav aria-label={label} className="min-w-0">
      {groups.map((group, groupIndex) => (
        <div
          key={groupIndex}
          className={
            groupIndex === 0
              ? "pb-4"
              : "border-t border-line py-4"
          }
        >
          {group.heading !== null && (
            <h2 className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-wider text-muted">
              {groupLabels[locale][group.heading]}
            </h2>
          )}

          <ul className="space-y-0.5">
            {group.items.map((index) => {
              const Icon = icons[index];
              const active = index === 0;

              return (
                <li key={index}>
                  <div
                    aria-current={active ? "page" : undefined}
                    aria-disabled={!active || undefined}
                    className={
                      active
                        ? "relative flex min-h-11 items-center gap-3 rounded-md bg-accent/5 px-3 py-2.5 text-sm font-semibold text-accent"
                        : "flex min-h-11 items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted"
                    }
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-accent"
                      />
                    )}

                    <Icon
                      aria-hidden
                      size={20}
                      weight="regular"
                      className="shrink-0"
                    />

                    <span className="min-w-0 flex-1 leading-snug">
                      {labels[locale][index]}
                    </span>

                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      {signOutTo && (
        <div className="border-t border-line py-4">
          <AccountSignOutButton
            locale={locale}
            redirectTo={signOutTo}
            icon={<SignOut aria-hidden size={20} weight="regular" className="shrink-0" />}
            className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent/5 disabled:cursor-wait disabled:text-muted"
            messageClassName="px-3"
          />
        </div>
      )}
    </nav>
  );
}
