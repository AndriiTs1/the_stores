"use client";

import { startTransition, useActionState, useCallback, useEffect, useId, useSyncExternalStore } from "react";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CustomerDetailsFields, PersonalNameFields } from "@/components/customer-details-fields";
import { checkoutFormSchema, errorText, type CheckoutFormInput, type CheckoutInput } from "@/lib/validation";
import { CHECKOUT_DEFAULTS, clearCheckoutDraft } from "@/lib/checkout-draft";
import type { CheckoutState } from "../actions";
import type { DeliveryCountry } from "@/lib/delivery-market";

const {
  name: legacyDefaultName,
  ...contactDefaults
} = CHECKOUT_DEFAULTS;

void legacyDefaultName;

const DEFAULTS: CheckoutFormInput = {
  ...contactDefaults,
  firstName: "",
  lastName: "",
};

const CHECKOUT_FIELD_ORDER = [
  "salutation",
  "firstName",
  "lastName",
  "email",
  "phone",
  "country",
  "zip",
  "city",
  "street",
  "addressDetails",
] as const satisfies readonly (keyof CheckoutFormInput)[];

type Labels = {
  contact: string;
  salutation: string;
  salutationNone: string;
  salutationMr: string;
  salutationMs: string;
  addressDetails: string;
  shipping: string;
  securePaymentInfo: string;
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
  /** Store-scoped key used to remove legacy checkout drafts. */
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
    fieldErrors: Partial<Record<keyof CheckoutFormInput, unknown>>,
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
    formState: { errors },
  } = useForm<CheckoutFormInput>({
    resolver: zodResolver(checkoutFormSchema),
    mode: "onTouched",
    shouldFocusError: false,
    defaultValues: DEFAULTS,
  });

  // Guest details live only in the mounted checkout form.
  // Remove legacy persisted drafts without touching other storage.
  useEffect(() => {
    clearCheckoutDraft(draftKey);
  }, [draftKey, draftAttempt]);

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

  const onValid = (values: CheckoutFormInput) => {
    const formData = new FormData();
    for (const [key, value] of Object.entries(values)) formData.set(key, value ?? "");
    startTransition(() => formAction(formData));
  };

  const onInvalid = (
    fieldErrors: FieldErrors<CheckoutFormInput>,
  ) => {
    focusFirstError(fieldErrors);
  };

  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const field = (
    key: keyof CheckoutInput | keyof CheckoutFormInput,
  ) => {
    const name = key === "name" ? "firstName" : key;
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
    <form action={formAction} onSubmit={handleSubmit(onValid, onInvalid)} noValidate className="@container h-fit min-w-0 self-start space-y-5 xl:col-start-1 xl:row-start-2 xl:space-y-4 xl:rounded-2xl xl:border xl:border-line xl:bg-background xl:p-7">
      <CustomerDetailsFields
        control={control}
        register={register}
        field={field}
        hydrated={hydrated}
        locale={locale}
        labels={labels}
        countries={countries}
        compactAddress
        addressActions={
          <div className="pt-[23px]">
            <button type="submit" className="btn btn-accent h-12 xl:h-10 w-full" disabled={closed || isPending} aria-busy={isPending}>
        <span className="truncate">{labels.submit}</span>
      </button>
          </div>
        }
        nameFields={
          <PersonalNameFields
            locale={locale}
            id={id}
            register={register}
            errors={{
              firstName: field("firstName").error,
              lastName: field("lastName").error,
            }}
          />
        }
      />

      {paymentMode === "stripe" && (
        <p className="text-center text-xs text-muted">
          {labels.securePaymentInfo}
        </p>
      )}


      {note && <p className="text-center text-xs text-muted">{note}</p>}
    </form>
  );
}
