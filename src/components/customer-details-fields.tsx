"use client";

import {
  Controller,
  type Control,
  type FieldPath,
  type UseFormRegister,
  type UseFormRegisterReturn,
} from "react-hook-form";
import { CountrySelect } from "@/components/ui/country-select";
import { PhoneInput } from "@/components/ui/phone-input";
import type { AccountProfileInput, CheckoutInput, CheckoutFormInput } from "@/lib/validation";
import type { DeliveryCountry } from "@/lib/delivery-market";

export type CustomerDetailsLabels = {
  contact: string;
  salutation: string;
  salutationMr: string;
  salutationMs: string;
  addressDetails: string;
  shipping: string;
  email: string;
  phone: string;
  name: string;
  address: string;
  zip: string;
  city: string;
  country: string;
};

type CustomerFieldState = {
  id: string;
  errorId: string;
  error?: string;
};

export function CustomerDetailsFields<
  T extends CheckoutInput | CheckoutFormInput | AccountProfileInput
>({
  control,
  register,
  field,
  hydrated,
  locale,
  labels,
  countries,
  headingLevel = "h2",
  nameFields,
  compactAddress = false,
  balancedAddress = false,
  addressActions,
}: {
  control: Control<T>;
  register: UseFormRegister<T>;
  field: (name: keyof CheckoutInput) => CustomerFieldState;
  hydrated: boolean;
  locale: string;
  labels: CustomerDetailsLabels;
  countries: DeliveryCountry[];
  headingLevel?: "h2" | "h3";
  nameFields?: React.ReactNode;
  compactAddress?: boolean;
  balancedAddress?: boolean;
  addressActions?: React.ReactNode;
}) {
  const Heading = headingLevel;

  const countryField = (
    <div className="min-w-0">
      <label htmlFor={field("country").id} className="mb-1 block text-sm font-medium leading-snug text-foreground">
        {labels.country}
      </label>
      <Controller
        control={control}
        name={"country" as FieldPath<T>}
        render={({ field: f }) => (
          <CountrySelect
            id={field("country").id}
            name={f.name}
            value={f.value ?? ""}
            onValueChange={f.onChange}
            onBlur={f.onBlur}
            countries={countries}
            locale={locale}
            ariaLabel={labels.country}
            inputRef={f.ref}
            className="h-12 xl:h-10 text-base xl:text-sm border-[#d4d4d4] bg-[#fafafa] transition-colors duration-150 hover:border-meta focus:bg-background focus:border-foreground aria-[invalid=true]:border-accent aria-[invalid=true]:focus:border-accent"
            invalid={!!field("country").error}
            describedBy={field("country").error ? field("country").errorId : undefined}
          />
        )}
      />
      <FieldError id={field("country").errorId} message={field("country").error} />
    </div>
  );

  const cityField = (
    <TextField
      {...field("city")}
      label={labels.city}
      autoComplete="address-level2"
      aria-required
      reg={register("city" as FieldPath<T>)}
    />
  );

  const postcodeField = (
    <TextField
      {...field("zip")}
      label={labels.zip}
      autoComplete="postal-code"
      inputMode="numeric"
      aria-required
      reg={register("zip" as FieldPath<T>)}
    />
  );

  const streetField = (
    <TextField
      {...field("street")}
      label={labels.address}
      autoComplete="address-line1"
      aria-required
      reg={register("street" as FieldPath<T>)}
    />
  );

  return (
      <div className={
          compactAddress
            ? "grid min-w-0 gap-5 @min-[560px]:grid-cols-2 @min-[560px]:gap-8"
            : "grid min-w-0 gap-5 @min-[560px]:grid-cols-2 @min-[560px]:gap-4"
        }>
        <section className="min-w-0 space-y-3 xl:space-y-2 [&_.group\/phone]:border-[#d4d4d4] xl:[&_.group\/phone]:h-10 xl:[&_.group\/phone_input]:text-sm [&_.group\/phone]:bg-[#fafafa] [&_.group\/phone]:transition-colors [&_.group\/phone]:duration-150 [&_.group\/phone:hover]:border-meta [&_.group\/phone:focus-within]:bg-background [&_.group\/phone:focus-within]:border-foreground [&_.group\/phone:focus-within]:ring-foreground [&_.group\/phone[aria-invalid=true]]:border-accent [&_.group\/phone[aria-invalid=true]:focus-within]:border-accent [&_.group\/phone[aria-invalid=true]:focus-within]:ring-accent">
          <Heading className="font-sans text-lg font-semibold leading-tight tracking-tight">{labels.contact}</Heading>

          <fieldset className="min-w-0">
            <legend className="mb-1 text-sm font-medium leading-snug text-foreground">
              {labels.salutation}
            </legend>
            <Controller
              control={control}
              name={"salutation" as FieldPath<T>}
              render={({ field: salutation }) => (
                <div className={
                  compactAddress
                    ? "grid grid-cols-2 gap-3"
                    : "grid grid-cols-2 gap-2"
                }>
                  <input
                    type="hidden"
                    name={salutation.name}
                    value={salutation.value ?? ""}
                  />
                  {([
                    ["mr", labels.salutationMr],
                    ["ms", labels.salutationMs],
                  ] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      id={
                        value === "mr"
                          ? field("salutation").id
                          : undefined
                      }
                      aria-describedby={
                        field("salutation").error
                          ? field("salutation").errorId
                          : undefined
                      }
                      aria-pressed={salutation.value === value}
                      onBlur={salutation.onBlur}
                      onClick={() =>
                        salutation.onChange(
                          salutation.value === value ? "" : value
                        )
                      }
                      className="flex min-h-12 min-w-0 items-center justify-center rounded-md border border-line bg-background px-2 text-sm transition-colors hover:bg-surface aria-pressed:border-foreground aria-pressed:bg-surface aria-pressed:font-medium xl:min-h-10"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            />
            <FieldError
              id={field("salutation").errorId}
              message={field("salutation").error}
            />
          </fieldset>

          {nameFields ?? (
            <TextField
              {...field("name")}
              label={labels.name}
              autoComplete="name"
              aria-required
              reg={register("name" as FieldPath<T>)}
            />
          )}
          <TextField
            {...field("email")}
            label={labels.email}
            type="email"
            autoComplete="email"
            aria-required
            reg={register("email" as FieldPath<T>)}
          />
          {hydrated ? (
            <div className="min-w-0">
              <label
                htmlFor={field("phone").id}
                className="mb-1 block text-sm font-medium leading-snug text-foreground"
              >
                {labels.phone}
              </label>
              <Controller
                control={control}
                name={"phone" as FieldPath<T>}
                render={({ field: f }) => (
                  <PhoneInput
                    id={field("phone").id}
                    name={f.name}
                    value={f.value}
                    onChange={f.onChange}
                    onBlur={f.onBlur}
                    inputRef={f.ref}
                    locale={locale}
                    invalid={!!field("phone").error}
                    describedBy={
                      field("phone").error
                        ? field("phone").errorId
                        : undefined
                    }
                  />
                )}
              />
              <FieldError
                id={field("phone").errorId}
                message={field("phone").error}
              />
            </div>
          ) : (
            <TextField
              {...field("phone")}
              label={labels.phone}
              type="tel"
              autoComplete="tel"
              reg={register("phone" as FieldPath<T>)}
            />
          )}

        </section>

        <section className="min-w-0 space-y-3 border-t border-line pt-4 @min-[560px]:border-t-0 @min-[560px]:pt-0 xl:space-y-2">
          <Heading className="font-sans text-lg font-semibold leading-tight tracking-tight">{labels.shipping}</Heading>
          {balancedAddress ? (
            <>
              {countryField}
              <div className="grid min-w-0 grid-cols-2 gap-3">
                {postcodeField}
                {cityField}
              </div>
              {streetField}
            </>
          ) : compactAddress ? (
            <>
              <div className="grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
                {countryField}
                {cityField}
              </div>
              <div className="grid min-w-0 grid-cols-[minmax(0,3fr)_minmax(0,7fr)] gap-3">
                {postcodeField}
                {streetField}
              </div>
            </>
          ) : (
            <>
              {countryField}
              <div className="grid min-w-0 grid-cols-[minmax(5rem,1fr)_minmax(0,2fr)] gap-2">
                {postcodeField}
                {cityField}
              </div>
              {streetField}
            </>
          )}

          <TextField
            {...field("addressDetails")}
            label={labels.addressDetails}
            autoComplete="address-line2"
            reg={register("addressDetails" as FieldPath<T>)}
          />
          {addressActions}
        </section>
      </div>
  );
}

export type PersonalNameInput = {
  firstName: string;
  lastName: string;
};

const PERSONAL_NAME_LABELS = {
  de: { firstName: "Vorname", lastName: "Nachname" },
  fr: { firstName: "Prénom", lastName: "Nom" },
  it: { firstName: "Nome", lastName: "Cognome" },
  en: { firstName: "First name", lastName: "Last name" },
};

export function PersonalNameFields<
  T extends PersonalNameInput
>({
  locale,
  id,
  register,
  errors,
}: {
  locale: string;
  id: string;
  register: UseFormRegister<T>;
  errors?: Partial<Record<keyof PersonalNameInput, string>>;
}) {
  const labels =
    PERSONAL_NAME_LABELS[
      locale as keyof typeof PERSONAL_NAME_LABELS
    ] ?? PERSONAL_NAME_LABELS.en;

  return (
    <div className="grid min-w-0 grid-cols-2 gap-3">
      <TextField
        id={`${id}-firstName`}
        errorId={`${id}-firstName-error`}
        error={errors?.firstName}
        label={labels.firstName}
        autoComplete="given-name"
        aria-required
        reg={register("firstName" as FieldPath<T>)}
      />
      <TextField
        id={`${id}-lastName`}
        errorId={`${id}-lastName-error`}
        error={errors?.lastName}
        label={labels.lastName}
        autoComplete="family-name"
        aria-required
        reg={register("lastName" as FieldPath<T>)}
      />
    </div>
  );
}

export function TextField({
  id,
  errorId,
  error,
  label,
  reg,
  className = "",
  ...props
}: {
  id: string;
  errorId: string;
  error?: string;
  label: string;
  reg: UseFormRegisterReturn;
  className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "id" | "className" | "name" | "onChange" | "onBlur">) {
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium leading-snug text-foreground">
        {label}
      </label>
      <input
        id={id}
        className="input h-12 xl:h-10 text-base xl:text-sm border-[#d4d4d4] bg-[#fafafa] transition-colors duration-150 hover:border-meta focus:bg-background focus:border-foreground aria-[invalid=true]:border-accent aria-[invalid=true]:focus:border-accent"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...props}
        {...reg}
      />
      <FieldError id={errorId} message={error} />
    </div>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="field-error" aria-live="polite">
      {message}
    </p>
  );
}
