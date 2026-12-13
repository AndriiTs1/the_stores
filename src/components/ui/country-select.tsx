"use client";

import {
  useId,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import * as Popover from "@radix-ui/react-popover";
import flags from "react-phone-number-input/flags";

import { getDict } from "@/lib/i18n";
import { searchEuropeanCountries } from "@/lib/country-registry";
import type { DeliveryCountry } from "@/lib/delivery-market";

type Props = {
  id: string;
  name?: string;
  value: string;
  countries: DeliveryCountry[];
  locale: string;
  ariaLabel: string;
  onValueChange: (value: string) => void;
  onBlur?: () => void;
  inputRef?: Ref<HTMLButtonElement>;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
};

function CountryFlag({
  country,
}: {
  country: DeliveryCountry;
}) {
  const Flag = flags[country.code];

  if (!Flag) return null;

  return (
    <span
      aria-hidden="true"
      className="flex h-4 w-6 shrink-0 items-center justify-center overflow-hidden rounded-sm [&_svg]:h-full [&_svg]:w-full"
    >
      <Flag title={country.name} />
    </span>
  );
}

export function CountrySelect({
  id,
  name,
  value,
  countries,
  locale,
  ariaLabel,
  onValueChange,
  onBlur,
  inputRef,
  invalid,
  describedBy,
  className = "",
}: Props) {
  const d = getDict(locale);
  const headingId = useId();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const searchRef = useRef<HTMLInputElement>(null);

  const selected = countries.find(
    (country) => country.code === value,
  );

  const results = useMemo(
    () => searchEuropeanCountries(countries, query),
    [countries, query],
  );

  const available = results.filter(
    (country) => country.available,
  );

  const unavailable = results.filter(
    (country) => !country.available,
  );

  const availableCount = countries.filter(
    (country) => country.available,
  ).length;

  const changeOpen = (next: boolean) => {
    setOpen(next);
    setQuery("");
    if (!next) onBlur?.();
  };

  const choose = (country: DeliveryCountry) => {
    if (!country.available) return;

    onValueChange(country.code);
    changeOpen(false);
  };

  const renderCountry = (country: DeliveryCountry) => (
    <button
      key={country.code}
      type="button"
      disabled={!country.available}
      aria-pressed={country.code === value}
      onClick={() => choose(country)}
      className="flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm hover:bg-surface focus-visible:bg-surface aria-pressed:bg-surface aria-pressed:font-semibold disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent"
    >
      <CountryFlag country={country} />

      <span className="min-w-0 flex-1 break-words">
        {country.name}
      </span>

      {!country.available ? (
        <span className="max-w-[42%] shrink-0 text-right text-xs leading-tight text-muted">
          {d.countryUnavailable}
        </span>
      ) : country.code === value ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          className="size-4 shrink-0 text-[#16855b]"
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
      ) : null}
    </button>
  );

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      aria-describedby={describedBy}
      className="min-w-0"
    >
    <Popover.Root
      open={open}
      onOpenChange={changeOpen}
      modal={false}
    >
      {name && (
        <input type="hidden" name={name} value={value} />
      )}

      <Popover.Trigger asChild>
        <button
          ref={inputRef}
          id={id}
          type="button"
          aria-label={`${ariaLabel}: ${selected?.name ?? ""}`}
          data-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onBlur={onBlur}
          className={`input flex min-w-0 items-center justify-between gap-2 text-left ${className} ${invalid ? "border-accent" : ""}`}
        >
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            {selected && (
              <CountryFlag country={selected} />
            )}
            <span className="truncate">
              {selected?.name ?? ariaLabel}
            </span>
          </span>

          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            className={`size-4 shrink-0 text-muted transition-transform ${
              open ? "rotate-180" : ""
            }`}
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
            searchRef.current?.focus({
              preventScroll: true,
            });
          }}
          className="z-50 flex w-[min(var(--radix-popover-trigger-width),calc(100vw-24px))] max-h-[min(420px,var(--radix-popover-content-available-height))] flex-col overflow-hidden rounded-lg border border-line bg-background shadow-lg"
        >
          <h2 id={headingId} className="sr-only">
            {ariaLabel}
          </h2>

          <div className="shrink-0 border-b border-line p-2">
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
              aria-label={d.countrySearch}
              placeholder={d.countrySearch}
              autoComplete="off"
              className="input h-10 w-full text-base focus:border-meta focus:ring-1 focus:ring-meta !outline-none"
            />
          </div>

          <div className="min-h-0 overflow-y-auto overscroll-contain p-1">
            {available.length > 0 && (
              <section aria-label={d.countryAvailable}>
                <h3 className="px-2 py-2 text-xs font-medium text-muted">
                  {d.countryAvailable}
                </h3>
                {available.map(renderCountry)}
              </section>
            )}

            {unavailable.length > 0 && (
              <section
                aria-label={d.countryOther}
                className={
                  available.length
                    ? "mt-1 border-t border-line pt-1"
                    : ""
                }
              >
                <h3 className="px-2 py-2 text-xs font-medium text-muted">
                  {d.countryOther}
                </h3>
                {unavailable.map(renderCountry)}
              </section>
            )}

            {results.length === 0 && (
              <p
                role="status"
                className="p-4 text-center text-sm text-muted"
              >
                {d.countryNoResults}
              </p>
            )}
          </div>

          <p className="shrink-0 border-t border-line px-2 py-2 text-center text-xs text-muted">
            {d.countryCoverage
              .replace("{available}", String(availableCount))
              .replace("{total}", String(countries.length))}
          </p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
    </div>
  );
}
