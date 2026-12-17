import { AccountEntryWorkspace } from "@/components/account-entry-workspace";
import { AccountEntrySwitcher } from "@/components/account-entry-switcher";
import { isRegistrationPreviewVisible } from "@/lib/registration-preview";

const entryCopy = {
  de: {
    title: "Willkommen bei THE STORES",
    subtitle: "Melden Sie sich bei Ihrem Konto an.",
    registerSubtitle: "Erstellen Sie Ihr Konto.",
    createAccount: "Konto erstellen",
    or: "ODER",
    comingSoon: "Die Registrierung wird in Kürze verfügbar sein.",
  },
  fr: {
    title: "Bienvenue chez THE STORES",
    subtitle: "Connectez-vous à votre compte.",
    registerSubtitle: "Créez votre compte.",
    createAccount: "Créer un compte",
    or: "OU",
    comingSoon: "La création de compte sera bientôt disponible.",
  },
  it: {
    title: "Benvenuto su THE STORES",
    subtitle: "Accedi al tuo account.",
    registerSubtitle: "Crea il tuo account.",
    createAccount: "Crea un account",
    or: "OPPURE",
    comingSoon: "La registrazione sarà disponibile a breve.",
  },
  en: {
    title: "Welcome to THE STORES",
    subtitle: "Sign in to your account.",
    registerSubtitle: "Create your account.",
    createAccount: "Create account",
    or: "OR",
    comingSoon: "Account registration will be available soon.",
  },
} as const;

type EntryLocale = keyof typeof entryCopy;

/**
 * Registration is not connected yet (decision D4): its preview exists only in local development, the same guard
 * as the development-only parts of src/lib/auth.ts, or in a signed demo session. Otherwise sign-in alone.
 */
export async function AccountEntryScreen({
  locale,
  returnTo,
  initialMode = "login",
}: {
  locale: EntryLocale;
  returnTo: string;
  base: string;
  initialMode?: "login" | "register";
}) {
  const copy = entryCopy[locale];
  const registrationPreview = await isRegistrationPreviewVisible();
  const safeMode =
    registrationPreview && initialMode === "register"
      ? "register"
      : "login";

  return (
    <AccountEntryWorkspace>
      <section aria-labelledby="account-entry-title">
        <AccountEntrySwitcher
          key={safeMode}
          initialMode={safeMode}
          locale={locale}
          returnTo={returnTo}
          heading={
            <h1
              id="account-entry-title"
              className="text-2xl font-semibold leading-tight break-words hyphens-auto"
            >
              {copy.title}
            </h1>
          }
          subtitles={{
            login: copy.subtitle,
            register: copy.registerSubtitle,
          }}
          registrationAvailable={registrationPreview}
        />
      </section>
    </AccountEntryWorkspace>
  );
}
