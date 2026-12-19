"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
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
  viewBinding,
}: {
  locale: Locale;
  labels: CustomerDetailsLabels;
  countries: DeliveryCountry[];
  previewNote: string;
  initialValues?: AccountProfileInput;
  canSave?: boolean;
  /** The page's opaque account-view binding; the server saves only for the session it was made for. */
  viewBinding: string | null;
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

  const trustedValues: AccountProfileInput = initialValues ?? {
    ...contactDefaults,
    firstName: "",
    lastName: "",
  };

  const {
    control,
    register,
    handleSubmit,
    reset,
    getValues,
    formState: {
      errors,
      isValid,
      isDirty,
      isSubmitting,
    },
  } = useForm<AccountProfileInput>({
    resolver: zodResolver(accountProfileSchema),
    mode: "onChange",
    defaultValues: trustedValues,
  });

  const formRef = useRef<HTMLFormElement>(null);
  const ready = useTrustedInitialization(formRef, reset, getValues, trustedValues);

  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const submit = handleSubmit(async (values) => {
    if (!ready || !canSave || !isDirty) return;

    setNotice(null);

    try {
      const result = await saveCustomerProfileAction(values, viewBinding);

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
    // Hidden and inert (already in the server HTML) until the fields hold this response's values only.
    <div
      className="@container mx-auto w-full min-w-0 max-w-[840px] space-y-4 rounded-2xl border border-line bg-background p-4 md:p-6 xl:p-7"
      style={ready ? undefined : { visibility: "hidden" }}
      inert={!ready}
      aria-busy={!ready}
      data-form-ready={ready ? "true" : "false"}
    >
    <form
      ref={formRef}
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

/** The free-text fields: uncontrolled inputs, the ones a browser restores on Back / Forward or reload. */
export const RESTORABLE_FIELDS = ["firstName", "lastName", "email", "zip", "city", "street", "addressDetails"] as const;
/** How long after showing the form a value change without the customer's input still counts as a late restore. */
export const RESTORE_WATCH_MS = 2000;

/** Whether every visible free-text input holds exactly the form's value (nothing the browser put back). */
export function fieldsMatch(form: HTMLFormElement | null, values: Record<string, unknown>): boolean {
  if (!form) return false;
  return RESTORABLE_FIELDS.every((name) =>
    Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)).every(
      (input) => input.value === String(values[name] ?? ""),
    ),
  );
}

/** True once the document's own loading (and with it any form restore by the browser) is over. */
function loadFinished(): boolean {
  const navigation = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  return navigation ? navigation.loadEventEnd > 0 : document.readyState === "complete";
}

export type TrustedInitialization = {
  /** Resolves once the document's own loading is over (Navigation Timing loadEventEnd, else pageshow). */
  loaded: () => Promise<void>;
  nextTask: () => Promise<void>;
  nextFrame: () => Promise<void>;
  /** Puts this response's values into every field (react-hook-form reset). */
  reset: () => void;
  /** Every free-text field shows exactly the form's value. */
  matches: () => boolean;
  setReady: (ready: boolean) => void;
  now: () => number;
  cancelled: () => boolean;
  /** The customer has touched the form (pointer, key, paste, focus, input): from then on changes are theirs. */
  interacted: () => boolean;
};

/**
 * Stage 3.8d.3a: on Back / Forward and reload, browsers put the previous document's field values back into
 * same-named fields (Chromium after load, WebKit by DOMContentLoaded), possibly another customer's. The form
 * stays hidden until loading is over, then takes this response's values (reset), checks on the next frame that
 * every free-text field shows exactly those, and only then shows itself. Never shown on doubt.
 *
 * Browsers restore fields only while a history entry loads, so waiting for the end of loading is the protection.
 * As a margin, for RESTORE_WATCH_MS after showing, and only until the customer first touches the form, a value
 * change they did not make hides the form and repeats the reset. The window starts after loading, so a long
 * load does not shorten it; the first touch ends it, so typing, pasting or the browser's autofill (which starts
 * with the customer's action) are never reset.
 */
export async function runTrustedInitialization(d: TrustedInitialization): Promise<void> {
  const settle = async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      d.reset();
      await d.nextFrame();
      if (d.cancelled()) return false;
      if (d.matches()) return true;
    }
    return false; // the fields never held the trusted values: stay hidden
  };
  await d.loaded();
  await d.nextTask();
  await d.nextFrame();
  if (d.cancelled() || !(await settle()) || d.cancelled()) return;
  d.setReady(true);
  const until = d.now() + RESTORE_WATCH_MS;
  while (!d.cancelled() && d.now() < until && !d.interacted()) {
    await d.nextFrame();
    if (d.cancelled() || d.interacted() || d.matches()) continue;
    d.setReady(false);
    if (!(await settle()) || d.cancelled()) return;
    d.setReady(true);
  }
}

/** Once per mount: a tab switch keeps the form (and unsaved input); a remount (bfcache restore) starts over. */
function useTrustedInitialization(
  formRef: React.RefObject<HTMLFormElement | null>,
  reset: (values: AccountProfileInput) => void,
  getValues: () => Record<string, unknown>,
  values: AccountProfileInput,
): boolean {
  const [ready, setReady] = useState(false);
  // This response's values, fixed for the life of this mount.
  const [trusted] = useState(values);

  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onPageShow: (() => void) | null = null;
    let interacted = false;
    const form = formRef.current;
    const touched = () => { interacted = true; };
    const TOUCH = ["pointerdown", "keydown", "paste", "focusin", "input"] as const;
    for (const type of TOUCH) form?.addEventListener(type, touched, { capture: true });
    void runTrustedInitialization({
      loaded: () => new Promise<void>((resolve) => {
        if (loadFinished()) return resolve();
        onPageShow = () => resolve();
        addEventListener("pageshow", onPageShow, { once: true });
      }),
      nextTask: () => new Promise<void>((resolve) => { timer = setTimeout(resolve, 0); }),
      nextFrame: () => new Promise<void>((resolve) => { frame = requestAnimationFrame(() => resolve()); }),
      reset: () => reset(trusted),
      matches: () => fieldsMatch(formRef.current, getValues()),
      setReady: (value) => { if (!cancelled) setReady(value); },
      now: () => performance.now(),
      cancelled: () => cancelled,
      interacted: () => interacted,
    });
    return () => {
      cancelled = true;
      for (const type of TOUCH) form?.removeEventListener(type, touched, { capture: true });
      cancelAnimationFrame(frame);
      if (timer) clearTimeout(timer);
      if (onPageShow) removeEventListener("pageshow", onPageShow);
    };
  }, [formRef, reset, getValues, trusted]);

  return ready;
}
