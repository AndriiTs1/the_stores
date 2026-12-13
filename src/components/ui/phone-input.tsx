"use client";

import {
  forwardRef,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ForwardRefExoticComponent,
  type PropsWithoutRef,
  type RefAttributes,
  type Ref,
} from "react";
import * as Popover from "@radix-ui/react-popover";
import InternationalPhoneInput, {
  type Country,
  type Value,
} from "react-phone-number-input";
import flags from "react-phone-number-input/flags";
import de from "react-phone-number-input/locale/de";
import fr from "react-phone-number-input/locale/fr";
import it from "react-phone-number-input/locale/it";
import en from "react-phone-number-input/locale/en";

import {
  DEFAULT_PHONE_COUNTRY,
  searchPhoneCountries,
} from "@/lib/phone";
import { getEuropeanPhoneCountries } from "@/lib/phone-market";

const translations = {
  de: {
    country: "Telefonvorwahl",
    search: "Land oder Vorwahl suchen",
    priority: "Bevorzugte Länder",
    remaining: "Weitere europäische Länder",
    empty: "Keine Ergebnisse",
    international: "International",
  },
  fr: {
    country: "Indicatif téléphonique",
    search: "Rechercher un pays ou un indicatif",
    priority: "Pays prioritaires",
    remaining: "Autres pays européens",
    empty: "Aucun résultat",
    international: "International",
  },
  it: {
    country: "Prefisso telefonico",
    search: "Cerca paese o prefisso",
    priority: "Paesi prioritari",
    remaining: "Altri paesi europei",
    empty: "Nessun risultato",
    international: "Internazionale",
  },
  en: {
    country: "Phone country code",
    search: "Search country or code",
    priority: "Priority countries",
    remaining: "Other European countries",
    empty: "No results",
    international: "International",
  },
};

const localizedLabels = { de, fr, it, en };

type Language = keyof typeof translations;

type CountrySelectProps = {
  value?: Country;
  onChange: (country?: Country) => void;
  disabled?: boolean;
  readOnly?: boolean;
  name?: string;
  onBlur?: () => void;
  onFocus?: () => void;
  locale: Language;
};

function CountryFlag({
  country,
  name,
}: {
  country?: Country;
  name: string;
}) {
  const Flag = country ? flags[country] : undefined;

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-4 w-6 shrink-0 items-center justify-center overflow-hidden rounded-sm [&_svg]:h-full [&_svg]:w-full"
    >
      {Flag ? (
        <Flag title={name} />
      ) : (
        <svg viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="1.5">
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <path d="M3 12h18" />
        </svg>
      )}
    </span>
  );
}

function PhoneCountrySelect({
  value,
  onChange,
  disabled,
  readOnly,
  onBlur,
  onFocus,
  locale,
}: CountrySelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const t = translations[locale];

  const market = useMemo(
    () => getEuropeanPhoneCountries(locale),
    [locale],
  );

  const countries = market.all;

  const results = useMemo(
    () => searchPhoneCountries(countries, query),
    [countries, query],
  );

  const selected = countries.find(
    (country) => country.code === value,
  );

  const choose = (country?: Country) => {
    onChange(country);
    setOpen(false);
    setQuery("");
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          disabled={disabled || readOnly}
          aria-label={`${t.country}: ${
            selected?.name ?? t.international
          } ${selected?.callingCode ?? ""}`}
          onBlur={onBlur}
          onFocus={onFocus}
          className="flex h-full shrink-0 items-center gap-1.5 rounded-l-md px-3 text-sm disabled:opacity-50"
        >
          <CountryFlag
            country={value}
            name={selected?.name ?? t.international}
          />

          <span data-phone-prefix className="tabular-nums group-has-[[data-phone-format=international]]/phone:hidden">
            {selected?.callingCode ?? "+"}
          </span>

          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className="size-3.5 shrink-0 text-muted"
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
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-labelledby={headingId}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            searchRef.current?.focus();
          }}
          className="z-50 flex max-h-[var(--radix-popover-content-available-height)] w-[min(320px,calc(100vw-24px))] flex-col overflow-hidden rounded-lg border border-line bg-background shadow-lg"
        >
          <div className="shrink-0 border-b border-line p-3">
            <p
              id={headingId}
              className="mb-2 text-sm font-semibold"
            >
              {t.country}
            </p>

            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) =>
                setQuery(event.target.value)
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                }
              }}
              aria-label={t.search}
              placeholder={t.search}
              autoComplete="off"
              className="input h-10 w-full text-base focus:border-meta focus:ring-1 focus:ring-meta !outline-none"
            />
          </div>

          <div className="min-h-0 max-h-72 overflow-y-auto overscroll-contain p-1">
            {!query.trim() && (
              <p className="px-3 pb-1 pt-2 text-xs font-medium text-muted">
                {t.priority}
              </p>
            )}

            {results.map((country, index) => (
              <div key={country.code}>
                {!query.trim() && index === market.priority.length && (
                  <p className="mx-2 mt-2 border-t border-line px-1 pb-1 pt-3 text-xs font-medium text-muted">
                    {t.remaining}
                  </p>
                )}
              <button
                type="button"
                aria-pressed={value === country.code}
                onClick={() => choose(country.code)}
                className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-surface aria-pressed:bg-surface aria-pressed:font-semibold"
              >
                <CountryFlag
                  country={country.code}
                  name={country.name}
                />

                <span className="min-w-0 flex-1">
                  {country.name}
                </span>

                <span className="shrink-0 tabular-nums text-muted">
                  {country.callingCode}
                </span>

                {value === country.code && (
                  <span
                    aria-hidden="true"
                    className="font-semibold text-[#16855b]"
                  >
                    ✓
                  </span>
                )}
              </button>
              </div>
            ))}

            {results.length === 0 && (
              <p
                role="status"
                className="p-4 text-center text-sm text-muted"
              >
                {t.empty}
              </p>
            )}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

type PhoneInputProps = {
  id?: string;
  name?: string;
  value?: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  locale?: string;
  defaultCountry?: Country;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
};

/**
 * react-phone-number-input 3.4.18 forwards its public
 * ref to the native input, but declares a class ref.
 * Keep the compatibility boundary local.
 */
type NativePhoneInputProps = PropsWithoutRef<
  ComponentProps<typeof InternationalPhoneInput>
> & RefAttributes<HTMLInputElement>;

const NativePhoneInput =
  InternationalPhoneInput as unknown as
    ForwardRefExoticComponent<NativePhoneInputProps>;

const NumberInput = forwardRef<
  HTMLInputElement,
  ComponentProps<"input">
>(function NumberInput({
  className = "",
  value,
  ...props
}, ref) {
  return (
    <input
      {...props}
      value={value}
      data-phone-format={
        typeof value === "string" && value.startsWith("+")
          ? "international"
          : "national"
      }
      ref={ref}
      className={`h-full min-w-0 flex-1 rounded-r-md border-0 bg-transparent px-3 text-base shadow-none !outline-none !ring-0 ${className}`}
    />
  );
});

export function PhoneInput({
  id,
  name,
  value,
  onChange,
  onBlur,
  locale = "en",
  defaultCountry = DEFAULT_PHONE_COUNTRY,
  disabled,
  invalid,
  describedBy,
  className = "",
  inputRef,
}: PhoneInputProps) {
  const language: Language =
    Object.hasOwn(translations, locale)
      ? (locale as Language)
      : "en";

  return (
    <NativePhoneInput
      id={id}
      name={name}
      value={(value || undefined) as Value | undefined}
      onChange={(next: Value | undefined) => onChange(next ?? "")}
      onBlur={onBlur}
      defaultCountry={defaultCountry}
      initialValueFormat="national"
      disabled={disabled}
      labels={localizedLabels[language]}
      flags={flags}
      countrySelectComponent={PhoneCountrySelect}
      countrySelectProps={{ locale: language }}
      inputComponent={NumberInput}
      ref={inputRef}
      autoComplete="tel"
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={`group/phone relative flex h-12 min-w-0 w-full items-center rounded-md border border-line bg-surface focus-within:border-meta focus-within:ring-1 focus-within:ring-meta xl:h-10 ${
        invalid ? "border-accent" : ""
      } ${className}`}
    />
  );
}
