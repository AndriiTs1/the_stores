"use client";

import { startTransition, useActionState, useCallback, useEffect, useId, useSyncExternalStore } from "react";
import { Controller, useForm, type FieldErrors, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CountrySelect } from "@/components/ui/country-select";
import { PhoneInput } from "@/components/ui/phone-input";
import { checkoutSchema, errorText, type CheckoutInput } from "@/lib/validation";
import { CHECKOUT_DEFAULTS as DEFAULTS, readCheckoutDraft as readDraft, prepareCheckoutDraft, writeCheckoutDraft, bindCheckoutDraft } from "@/lib/checkout-draft";
import type { CheckoutState } from "../actions";
import type { DeliveryCountry } from "@/lib/delivery-market";

const CHECKOUT_FIELD_ORDER = [
  "salutation",
  "name",
  "email",
  "phone",
  "country",
  "zip",
  "city",
  "street",
  "addressDetails",
] as const satisfies readonly (keyof CheckoutInput)[];

type Labels = {
  contact: string;
  salutation: string;
  salutationNone: string;
  salutationMr: string;
  salutationMs: string;
  addressDetails: string;
  shipping: string;
  shippingMethodInfo: string;
  securePaymentInfo: string;
  shippingCost: string;
  email: string;
  phone: string;
  name: string;
  address: string;
  zip: string;
  city: string;
  country: string;
  submit: string;
};

export function CheckoutForm({
  action,
  draftKey,
  draftAttempt = "",
  locale,
  labels,
  countries,
  closed = false,
  paymentMode,
  note,
}: {
  action: (state: CheckoutState, formData: FormData) => Promise<CheckoutState>;
  /** sessionStorage key (per store): preserves entered data during client navigation. */
  draftKey: string;
  draftAttempt?: string;
  locale: string;
  labels: Labels;
  countries: DeliveryCountry[];
  /** Orders are switched off: the button stays disabled (labels.submit then says so). */
  closed?: boolean;
  paymentMode: "stripe" | "test" | "closed";
  note?: string;
}) {
  const id = useId();

  const focusFirstError = useCallback((
    fieldErrors: Partial<Record<keyof CheckoutInput, unknown>>,
  ) => {
    const first = CHECKOUT_FIELD_ORDER.find(
      (name) => fieldErrors[name],
    );

    if (first) {
      document.getElementById(`${id}-${first}`)?.focus();
    }
  }, [id]);

  const [state, formAction, isPending] = useActionState(action, {});
  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    subscribe,
    trigger,
    getValues,
    formState: { errors, dirtyFields },
  } = useForm<CheckoutInput>({
    resolver: zodResolver(checkoutSchema),
    mode: "onTouched",
    shouldFocusError: false,
    defaultValues: DEFAULTS,
  });

  // Subscribe to dirty fields for RHF's keepDirtyValues restoration.
  void dirtyFields;

  // Restore before subscribing, so initialization cannot overwrite the saved draft.
  useEffect(() => {
    prepareCheckoutDraft(draftKey);
    bindCheckoutDraft(draftKey, draftAttempt);

    const draft = readDraft(draftKey);

    if (draft) {
      reset(
        { ...DEFAULTS, ...draft },
        {
          keepDefaultValues: true,
          keepDirtyValues: true,
        },
      );
    }

    const unsubscribe = subscribe({
      formState: { values: true },
      callback: ({ values }) => {
        writeCheckoutDraft(draftKey, values);
      },
    });

    const currentValues = getValues();

    const hasEnteredValues = (
      Object.keys(DEFAULTS) as (keyof CheckoutInput)[]
    ).some((key) => currentValues[key] !== DEFAULTS[key]);

    if (draft || hasEnteredValues) {
      writeCheckoutDraft(draftKey, currentValues);
    }

    if (draft) {
      const filled = (
        Object.keys(draft) as (keyof CheckoutInput)[]
      ).filter((key) => key !== "country" && draft[key]);

      if (filled.length) void trigger(filled);
    }

    return unsubscribe;
  }, [draftKey, draftAttempt, reset, subscribe, trigger, getValues]);

  // The server re-validates with the same schema; show its errors on the same fields.
  useEffect(() => {
    const serverErrors = state.fieldErrors ?? {};

    for (const name of CHECKOUT_FIELD_ORDER) {
      const code = serverErrors[name];

      if (code) {
        setError(name, {
          type: "server",
          message: code,
        });
      }
    }

    focusFirstError(serverErrors);
  }, [state, setError, focusFirstError]);

  const onValid = (values: CheckoutInput) => {
    const formData = new FormData();
    for (const [key, value] of Object.entries(values)) formData.set(key, value ?? "");
    startTransition(() => formAction(formData));
  };

  const onInvalid = (
    fieldErrors: FieldErrors<CheckoutInput>,
  ) => {
    focusFirstError(fieldErrors);
  };

  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const field = (name: keyof CheckoutInput) => {
    // Before hydration (no-JS submit) server errors render straight from state; afterwards setError owns them.
    const message = errors[name]?.message ?? (hydrated ? undefined : state.fieldErrors?.[name]);
    return {
      id: `${id}-${name}`,
      errorId: `${id}-${name}-error`,
      error: message ? errorText(message, locale) : undefined,
    };
  };

  return (
    // `action` is the no-JS fallback; with JS, handleSubmit validates first and calls preventDefault.
    <form action={formAction} onSubmit={handleSubmit(onValid, onInvalid)} noValidate className="@container h-fit min-w-0 self-start space-y-5 xl:space-y-3 xl:rounded-xl xl:border xl:border-line xl:bg-background xl:p-4">
      <div className="grid min-w-0 gap-5 @min-[560px]:grid-cols-2 @min-[560px]:gap-4">
        <section className="min-w-0 space-y-3 xl:space-y-2">
          <h2 className="font-semibold">{labels.contact}</h2>

          <fieldset className="min-w-0">
            <legend className="mb-1 text-sm font-medium leading-snug text-foreground">
              {labels.salutation}
            </legend>
            <Controller
              control={control}
              name="salutation"
              render={({ field: salutation }) => (
                <div className="grid grid-cols-2 gap-2">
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

          <TextField
            {...field("name")}
            label={labels.name}
            autoComplete="name"
            aria-required
            reg={register("name")}
          />
          <TextField
            {...field("email")}
            label={labels.email}
            type="email"
            autoComplete="email"
            aria-required
            reg={register("email")}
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
                name="phone"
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
              reg={register("phone")}
            />
          )}

        </section>

        <section className="min-w-0 space-y-3 border-t border-line pt-4 @min-[560px]:border-t-0 @min-[560px]:pt-0 xl:space-y-2">
          <h2 className="font-semibold">{labels.shipping}</h2>
          <div className="min-w-0">
            <label htmlFor={field("country").id} className="mb-1 block text-sm font-medium leading-snug text-foreground">
              {labels.country}
            </label>
            <Controller
              control={control}
              name="country"
              render={({ field: f }) => (
                <CountrySelect
                  id={field("country").id}
                  name={f.name}
                  value={f.value}
                  onValueChange={f.onChange}
                  onBlur={f.onBlur}
                  countries={countries}
                  locale={locale}
                  ariaLabel={labels.country}
                  inputRef={f.ref}
                  className="h-12 xl:h-10 text-base border-line focus:border-meta aria-[invalid=true]:border-accent"
                  invalid={!!field("country").error}
                  describedBy={field("country").error ? field("country").errorId : undefined}
                />
              )}
            />
            <FieldError id={field("country").errorId} message={field("country").error} />
          </div>

          <div className="grid min-w-0 grid-cols-[minmax(5rem,1fr)_minmax(0,2fr)] gap-2">
          <TextField
            {...field("zip")}
            label={labels.zip}
            autoComplete="postal-code"
            inputMode="numeric"
            aria-required
            reg={register("zip")}
          />
          <TextField
            {...field("city")}
            label={labels.city}
            autoComplete="address-level2"
            aria-required
            reg={register("city")}
          />

          </div>
          <TextField
            {...field("street")}
            label={labels.address}
            autoComplete="address-line1"
            aria-required
            reg={register("street")}
          />

          <TextField
            {...field("addressDetails")}
            label={labels.addressDetails}
            autoComplete="address-line2"
            reg={register("addressDetails")}
          />
        </section>
      </div>

      <div className="space-y-3 rounded-lg border border-line p-4 text-sm">
        <div className="flex items-center justify-between gap-3">
          <span className="font-medium">{labels.shippingMethodInfo}</span>
          <span className="shrink-0 font-semibold">{labels.shippingCost}</span>
        </div>
        {paymentMode === "stripe" && (
          <p className="border-t border-line pt-3 text-muted">
            {labels.securePaymentInfo}
          </p>
        )}
      </div>

      <button type="submit" className="btn btn-accent w-full" disabled={closed || isPending} aria-busy={isPending}>
        <span className="truncate">{labels.submit}</span>
      </button>
      {note && <p className="text-center text-xs text-muted">{note}</p>}
    </form>
  );
}

function TextField({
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
        className="input h-12 xl:h-10 text-base border-line focus:border-meta aria-[invalid=true]:border-accent"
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
