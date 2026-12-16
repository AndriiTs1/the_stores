"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff } from "lucide-react";

type Locale = "de" | "fr" | "it" | "en";

const PASSWORD_MIN = 15;
const PASSWORD_MAX = 128;

const copy = {
  en: {
    first: "First name",
    last: "Last name",
    email: "Email address",
    password: "Password",
    passwordHint: `At least ${PASSWORD_MIN} characters`,
    showPassword: "Show password",
    hidePassword: "Hide password",
    consentBefore: "I accept the",
    terms: "Terms & conditions",
    consentJoin: "and the",
    privacy: "Privacy policy",
    consentAfter: ".",
    submit: "Create account",
    status: "Registration is not available yet. No account will be created.",
    checked: "Your details are valid, but registration is not available yet. No account has been created.",
    firstRequired: "Enter your first name",
    lastRequired: "Enter your last name",
    invalidEmail: "Enter a valid email address",
    passwordShort: `Use at least ${PASSWORD_MIN} characters`,
    passwordLong: `Use at most ${PASSWORD_MAX} characters`,
    consentRequired: "Accept the terms and the privacy policy to continue",
  },
  de: {
    first: "Vorname",
    last: "Nachname",
    email: "E-Mail-Adresse",
    password: "Passwort",
    passwordHint: `Mindestens ${PASSWORD_MIN} Zeichen`,
    showPassword: "Passwort anzeigen",
    hidePassword: "Passwort ausblenden",
    consentBefore: "Ich akzeptiere die",
    terms: "AGB",
    consentJoin: "und die",
    privacy: "Datenschutzerklärung",
    consentAfter: ".",
    submit: "Konto erstellen",
    status: "Die Registrierung ist noch nicht verfügbar. Es wird kein Konto erstellt.",
    checked: "Ihre Angaben sind gültig, aber die Registrierung ist noch nicht verfügbar. Es wurde kein Konto erstellt.",
    firstRequired: "Geben Sie Ihren Vornamen ein",
    lastRequired: "Geben Sie Ihren Nachnamen ein",
    invalidEmail: "Geben Sie eine gültige E-Mail-Adresse ein",
    passwordShort: `Mindestens ${PASSWORD_MIN} Zeichen verwenden`,
    passwordLong: `Höchstens ${PASSWORD_MAX} Zeichen verwenden`,
    consentRequired: "Akzeptieren Sie die AGB und die Datenschutzerklärung, um fortzufahren",
  },
  fr: {
    first: "Prénom",
    last: "Nom",
    email: "Adresse e-mail",
    password: "Mot de passe",
    passwordHint: `Au moins ${PASSWORD_MIN} caractères`,
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    consentBefore: "J’accepte les",
    terms: "conditions générales",
    consentJoin: "et la",
    privacy: "politique de confidentialité",
    consentAfter: ".",
    submit: "Créer un compte",
    status: "L’inscription n’est pas encore disponible. Aucun compte ne sera créé.",
    checked: "Vos informations sont valides, mais l’inscription n’est pas encore disponible. Aucun compte n’a été créé.",
    firstRequired: "Saisissez votre prénom",
    lastRequired: "Saisissez votre nom",
    invalidEmail: "Saisissez une adresse e-mail valide",
    passwordShort: `Utilisez au moins ${PASSWORD_MIN} caractères`,
    passwordLong: `Utilisez au plus ${PASSWORD_MAX} caractères`,
    consentRequired: "Acceptez les conditions générales et la politique de confidentialité pour continuer",
  },
  it: {
    first: "Nome",
    last: "Cognome",
    email: "Indirizzo e-mail",
    password: "Password",
    passwordHint: `Almeno ${PASSWORD_MIN} caratteri`,
    showPassword: "Mostra password",
    hidePassword: "Nascondi password",
    consentBefore: "Accetto le",
    terms: "condizioni generali",
    consentJoin: "e l’",
    privacy: "informativa sulla privacy",
    consentAfter: ".",
    submit: "Crea account",
    status: "La registrazione non è ancora disponibile. Non verrà creato alcun account.",
    checked: "I tuoi dati sono validi, ma la registrazione non è ancora disponibile. Non è stato creato alcun account.",
    firstRequired: "Inserisci il tuo nome",
    lastRequired: "Inserisci il tuo cognome",
    invalidEmail: "Inserisci un indirizzo e-mail valido",
    passwordShort: `Usa almeno ${PASSWORD_MIN} caratteri`,
    passwordLong: `Usa al massimo ${PASSWORD_MAX} caratteri`,
    consentRequired: "Accetta le condizioni generali e l’informativa sulla privacy per continuare",
  },
} as const;

function createRegistrationSchema(locale: Locale) {
  const t = copy[locale];

  return z.object({
    firstName: z.string().trim().min(1, t.firstRequired).max(100),
    lastName: z.string().trim().min(1, t.lastRequired).max(100),
    email: z.email(t.invalidEmail).trim().max(254, t.invalidEmail),
    password: z.string().min(PASSWORD_MIN, t.passwordShort).max(PASSWORD_MAX, t.passwordLong),
    consent: z.boolean().refine((value) => value, t.consentRequired),
  });
}

type RegistrationValues = z.infer<ReturnType<typeof createRegistrationSchema>>;

const INPUT = "input h-12 text-base";
const ERROR = "text-xs leading-5 text-accent";

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-2.5">
      <label htmlFor={id} className="block text-sm font-medium tracking-tight">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className={ERROR}>
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Customer registration, not connected yet: it validates in the browser only and never sends anything.
 * The status line says so from the start; a valid form only confirms that no account was created.
 */
export function AccountRegistrationForm({
  locale,
  legalUrls,
}: {
  locale: Locale;
  legalUrls: { terms: string; privacy: string };
}) {
  const t = copy[locale];
  const [showPassword, setShowPassword] = useState(false);
  const [checked, setChecked] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegistrationValues>({
    resolver: zodResolver(createRegistrationSchema(locale)),
    mode: "onTouched",
    defaultValues: { firstName: "", lastName: "", email: "", password: "", consent: false },
  });

  const invalid = (name: keyof RegistrationValues, describedBy?: string) => ({
    "aria-invalid": Boolean(errors[name]),
    "aria-describedby":
      [describedBy, errors[name] ? `register-${name}-error` : undefined].filter(Boolean).join(" ") || undefined,
  });

  const submit = handleSubmit(
    () => setChecked(true),
    () => setChecked(false),
  );

  return (
    <form onSubmit={submit} noValidate className="flex h-full flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 @min-[19rem]:grid-cols-2 @min-[19rem]:gap-3">
        <Field id="register-firstName" label={t.first} error={errors.firstName?.message}>
          <input
            id="register-firstName"
            autoComplete="given-name"
            maxLength={100}
            className={INPUT}
            {...invalid("firstName")}
            {...register("firstName")}
          />
        </Field>

        <Field id="register-lastName" label={t.last} error={errors.lastName?.message}>
          <input
            id="register-lastName"
            autoComplete="family-name"
            maxLength={100}
            className={INPUT}
            {...invalid("lastName")}
            {...register("lastName")}
          />
        </Field>
      </div>

      <Field id="register-email" label={t.email} error={errors.email?.message}>
        <input
          id="register-email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={254}
          className={INPUT}
          {...invalid("email")}
          {...register("email")}
        />
      </Field>

      <div className="min-w-0 space-y-2.5">
        {/* The requirement sits on the label's line: no extra row, and an error gets its own line below the field. */}
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <label htmlFor="register-password" className="block text-sm font-medium tracking-tight">
            {t.password}
          </label>
          <span id="register-password-hint" className="text-xs text-muted">
            {t.passwordHint}
          </span>
        </div>
        <div className="relative">
          <input
            id="register-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            className={`${INPUT} pr-14`}
            {...invalid("password", "register-password-hint")}
            {...register("password")}
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? t.hidePassword : t.showPassword}
            aria-pressed={showPassword}
            className="absolute top-0.5 right-0.5 flex size-11 items-center justify-center rounded-md text-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-foreground"
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
        {errors.password && (
          <p id="register-password-error" role="alert" className={ERROR}>
            {errors.password.message}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <label className="flex min-h-11 items-center gap-3 text-sm leading-snug text-muted">
          <input
            type="checkbox"
            className="size-5 shrink-0 accent-foreground"
            {...invalid("consent")}
            {...register("consent")}
          />
          <span className="min-w-0 break-words hyphens-auto">
            {t.consentBefore}{" "}
            <Link href={legalUrls.terms} target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-4 hover:text-accent">
              {t.terms}
            </Link>{" "}
            {t.consentJoin}
            {t.consentJoin.endsWith("’") ? "" : " "}
            <Link href={legalUrls.privacy} target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-4 hover:text-accent">
              {t.privacy}
            </Link>
            {t.consentAfter}
          </span>
        </label>
        {errors.consent && (
          <p id="register-consent-error" role="alert" className={ERROR}>
            {errors.consent.message}
          </p>
        )}
      </div>

      <button type="submit" className="btn btn-accent h-auto min-h-12 w-full leading-tight whitespace-normal! [overflow-wrap:anywhere]">
        {t.submit}
      </button>

      <p role="status" className="mt-auto pt-1 text-center text-xs leading-5 text-muted">
        {checked ? t.checked : t.status}
      </p>
    </form>
  );
}
