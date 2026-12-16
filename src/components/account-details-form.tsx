"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CustomerDetailsFields,
  PersonalNameFields,
  type CustomerDetailsLabels,
} from "@/components/customer-details-fields";
import { CHECKOUT_DEFAULTS } from "@/lib/checkout-draft";
import {
  accountProfileSchema,
  errorText,
  type AccountProfileInput,
  type CheckoutInput,
} from "@/lib/validation";
import type { DeliveryCountry } from "@/lib/delivery-market";
import type { Locale } from "@/lib/i18n";
import {
  saveCustomerProfileAction,
} from "@/app/s/[site]/[locale]/account/actions";

export function AccountDetailsForm({
  locale,
  labels,
  countries,
  previewNote,
  initialValues,
  canSave = false,
}: {
  locale: Locale;
  labels: CustomerDetailsLabels;
  countries: DeliveryCountry[];
  previewNote: string;
  initialValues?: AccountProfileInput;
  canSave?: boolean;
}) {
  const id = useId();
  const [notice, setNotice] = useState<
    "success" | "error" | null
  >(null);

  const messages = {
    de: {
      saving: "Wird gespeichert...",
      success: "Änderungen gespeichert.",
      error: "Speichern fehlgeschlagen. Bitte erneut versuchen.",
    },
    fr: {
      saving: "Enregistrement...",
      success: "Modifications enregistrées.",
      error: "Échec de l’enregistrement. Veuillez réessayer.",
    },
    it: {
      saving: "Salvataggio...",
      success: "Modifiche salvate.",
      error: "Salvataggio non riuscito. Riprova.",
    },
    en: {
      saving: "Saving...",
      success: "Changes saved.",
      error: "Unable to save changes. Please try again.",
    },
  };

  const message =
    messages[locale as keyof typeof messages] ??
    messages.en;

  const saveLabels = {
    de: "Änderungen speichern",
    fr: "Enregistrer les modifications",
    it: "Salva modifiche",
    en: "Save changes",
  };

  const saveLabel =
    saveLabels[locale as keyof typeof saveLabels] ??
    saveLabels.en;

  const {
    name: legacyDefaultName,
    ...contactDefaults
  } = CHECKOUT_DEFAULTS;

  void legacyDefaultName;

  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: {
      errors,
      isValid,
      isDirty,
      isSubmitting,
    },
  } = useForm<AccountProfileInput>({
    resolver: zodResolver(accountProfileSchema),
    mode: "onChange",
    defaultValues: initialValues ?? {
      ...contactDefaults,
      firstName: "",
      lastName: "",
    },
  });

  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const submit = handleSubmit(async (values) => {
    if (!canSave || !isDirty) return;

    setNotice(null);

    try {
      const result = await saveCustomerProfileAction(values);

      if (!result.ok) {
        setNotice("error");
        return;
      }

      reset(values);
      setNotice("success");
    } catch {
      setNotice("error");
    }
  });

  const field = (
    key: keyof CheckoutInput | keyof AccountProfileInput,
  ) => {
    const name = key === "name" ? "firstName" : key;
    const message = errors[name]?.message;

    return {
      id: `${id}-${name}`,
      errorId: `${id}-${name}-error`,
      error: message ? errorText(message, locale) : undefined,
    };
  };

  return (
    <div className="@container mx-auto w-full min-w-0 max-w-[840px] space-y-4 rounded-2xl border border-line bg-background p-4 md:p-6 xl:p-7">
    <form
      onSubmit={submit}
      onChange={() => {
        if (notice) setNotice(null);
      }}
      noValidate
      className="space-y-4">
      {!canSave && previewNote && (
        <p className="text-sm text-meta">{previewNote}</p>
      )}
      <CustomerDetailsFields
        control={control}
        register={register}
        field={field}
        hydrated={hydrated}
        locale={locale}
        labels={labels}
        countries={countries}
        headingLevel="h3"
        compactAddress
        balancedAddress
        addressActions={
          <div className="pt-[23px]">
            <button
              type="submit"
              disabled={!canSave || !isValid || !isDirty || isSubmitting}
              aria-busy={isSubmitting}
              className="btn btn-accent h-12 xl:h-10 w-full"
            >
              {isSubmitting ? message.saving : saveLabel}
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
      {notice && (
        <p
          role={notice === "error" ? "alert" : "status"}
          className={
            notice === "error"
              ? "text-sm text-accent"
              : "text-sm text-green-700"
          }
        >
          {message[notice]}
        </p>
      )}
    </form>
    </div>
  );
}
