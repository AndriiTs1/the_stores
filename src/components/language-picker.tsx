"use client";

import { StorefrontLink as Link } from "@/components/storefront-navigation";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import * as Popover from "@radix-ui/react-popover";
import { LANGUAGE_NAMES } from "@/lib/i18n";
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, switchLocaleHref } from "@/lib/locale-path";
import { readHash, subscribeHash } from "@/lib/url-hash";

/**
 * href of the current page in another language: only the locale segment changes, query and #hash stay
 * (so an open account panel, #account, is open again in the new language).
 */
function useLocaleHref(base: string) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const here = `${pathname}${search ? `?${search}` : ""}${hash}`;
  return (locale: string) => switchLocaleHref(here, base, locale);
}

/**
 * One look for a language everywhere (header, account screen): the current one red and bold with
 * a 2px red line under the letters, no circle or plate; the others grey, dark on hover or press. 44×44 tap area.
 */
type LanguageAppearance = "default" | "dark";

const languageClass = (
  selected: boolean,
  appearance: LanguageAppearance
) =>
  appearance === "dark"
    ? `inline-flex size-11 shrink-0 items-center justify-center rounded text-[12px] uppercase no-underline hover:no-underline ${
        selected
          ? "font-semibold text-white"
          : "font-medium text-white/65 hover:text-white"
      }`
    :
  `inline-flex size-11 items-center justify-center rounded text-[13px] uppercase md:w-9 lg:w-11 ${
    selected
      ? "font-bold text-accent underline decoration-2 underline-offset-[6px]"
      : "font-medium text-meta hover:text-foreground active:text-foreground"
  }`;

const remember = (locale: string) => {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; samesite=lax`;
};

/**
 * DE FR IT EN as plain text in the shared language style: in the header from md, on the account screen on phones.
 * Links to the same page in that language (no scroll to top), remembered in the NEXT_LOCALE cookie.
 */
export function LanguageButtons({
  locales,
  current,
  base,
  appearance = "default",
}: {
  locales: string[];
  current: string;
  base: string;
  appearance?: LanguageAppearance;
}) {
  const hrefFor = useLocaleHref(base);
  return <LanguageButtonRow locales={locales} current={current} hrefFor={hrefFor} appearance={appearance} />;
}

/** Server fallback while useSearchParams suspends (and without JavaScript): same look, links to `path` in each language. */
export function LanguageButtonsFallback({
  locales,
  current,
  base,
  path = "",
  appearance = "default",
}: {
  locales: string[];
  current: string;
  base: string;
  /** This page after the locale when the server knows it (e.g. "/account"); else the store root. */
  path?: string;
  appearance?: LanguageAppearance;
}) {
  return <LanguageButtonRow locales={locales} current={current} hrefFor={(l) => `${base}/${l}${path}`} appearance={appearance} />;
}

function LanguageButtonRow({
  locales,
  current,
  hrefFor,
  appearance,
}: {
  locales: string[];
  current: string;
  hrefFor: (l: string) => string;
  appearance: LanguageAppearance;
}) {
  return (
    // translate="no": browser translators must not turn "DE FR IT EN" into other words.
    <div translate="no" className="flex">
      {locales.map((l) => (
        <Link
          key={l}
          href={hrefFor(l)}
          hrefLang={l}
          lang={l}
          scroll={false}
          aria-label={LANGUAGE_NAMES[l] ?? l}
          aria-current={l === current ? "true" : undefined}
          onNavigate={() => remember(l)}
          className={languageClass(l === current, appearance)}
        >
          {appearance === "dark" ? (
            <span className={`rounded border px-1.5 py-0.5 ${
              l === current ? "border-white/50" : "border-transparent"
            }`}>
              {l}
            </span>
          ) : l}
        </Link>
      ))}
    </div>
  );
}


/** Compact tablet language navigation using the existing locale links. */
export function LanguageDropdown({
  locales,
  current,
  base,
  label,
}: {
  locales: string[];
  current: string;
  base: string;
  label: string;
}) {
  const hrefFor = useLocaleHref(base);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const tablet = window.matchMedia(
      "(48rem <= width < 64rem)"
    );

    const closeOutsideTablet = () => {
      if (!tablet.matches) setOpen(false);
    };

    closeOutsideTablet();
    tablet.addEventListener("change", closeOutsideTablet);

    return () => {
      tablet.removeEventListener("change", closeOutsideTablet);
    };
  }, []);

  return (
    <Popover.Root open={open} onOpenChange={setOpen} modal={false}>
      <Popover.Trigger asChild>
        <button
          type="button"
          translate="no"
          aria-label={`${label}: ${LANGUAGE_NAMES[current] ?? current}`}
          className="inline-flex h-11 w-[72px] shrink-0 items-center justify-center gap-2 rounded-md text-sm font-bold uppercase text-accent hover:bg-surface"
        >
          <span>{current}</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className={`size-4 text-foreground transition-transform ${open ? "rotate-180" : ""}`}
          >
            <path
              d="M4 6l4 4 4-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="end"
          sideOffset={6}
          collisionPadding={12}
          aria-label={label}
          className="z-50 w-48 rounded-lg border border-line bg-background p-1 shadow-lg"
        >
          <nav aria-label={label} translate="no">
            {locales.map((locale) => (
              <Link
                key={locale}
                href={hrefFor(locale)}
                hrefLang={locale}
                lang={locale}
                scroll={false}
                aria-current={locale === current ? "true" : undefined}
                onNavigate={() => {
                  remember(locale);
                  setOpen(false);
                }}
                className={`flex min-h-11 items-center gap-3 rounded-md px-3 text-sm no-underline hover:bg-surface hover:no-underline ${
                  locale === current
                    ? "bg-surface font-semibold"
                    : "text-foreground"
                }`}
              >
                <span className={`w-6 uppercase ${
                  locale === current ? "text-accent" : "text-meta"
                }`}>
                  {locale}
                </span>
                <span className="flex-1">
                  {LANGUAGE_NAMES[locale] ?? locale}
                </span>
                {locale === current && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    className="size-4 text-accent"
                  >
                    <path
                      d="M3.5 8.5l3 3 6-7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </Link>
            ))}
          </nav>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
