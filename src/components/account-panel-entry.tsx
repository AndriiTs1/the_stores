import { User } from "@phosphor-icons/react/dist/ssr";
import { AccountSignOutButton } from "@/components/account-sign-out";
import { StorefrontLink as Link } from "@/components/storefront-navigation";
import { getAccountPanelState } from "@/lib/account-panel-state";
import { isRegistrationPreviewVisible } from "@/lib/registration-preview";

const copy = {
  de: {
    welcome: "Willkommen bei THE STORES",
    subtitle: "Melden Sie sich bei Ihrem Konto an.",
    login: "Anmelden",
    register: "Konto erstellen",
    preview: "Registrierung – nur Vorschau",
    account: "Mein Konto",
    verify: "E-Mail-Adresse bestätigen",
    error: "Ihr Konto konnte nicht geladen werden",
    retry: "Erneut versuchen",
  },
  fr: {
    welcome: "Bienvenue chez THE STORES",
    subtitle: "Connectez-vous à votre compte.",
    login: "Se connecter",
    register: "Créer un compte",
    preview: "Inscription – aperçu uniquement",
    account: "Mon compte",
    verify: "Confirmez votre adresse e-mail",
    error: "Impossible de charger votre compte",
    retry: "Réessayer",
  },
  it: {
    welcome: "Benvenuto su THE STORES",
    subtitle: "Accedi al tuo account.",
    login: "Accedi",
    register: "Crea un account",
    preview: "Registrazione – solo anteprima",
    account: "Il mio account",
    verify: "Conferma il tuo indirizzo e-mail",
    error: "Impossibile caricare il tuo account",
    retry: "Riprova",
  },
  en: {
    welcome: "Welcome to THE STORES",
    subtitle: "Sign in to your account.",
    login: "Sign in",
    register: "Create account",
    preview: "Registration – preview only",
    account: "My account",
    verify: "Verify your email address",
    error: "Unable to load your account",
    retry: "Try again",
  },
} as const;

const buttonClass =
  "btn min-h-12 w-full text-center leading-tight whitespace-normal! [overflow-wrap:anywhere]";

export async function AccountPanelEntry({
  base,
  locale,
}: {
  base: string;
  locale: keyof typeof copy;
}) {
  const state = await getAccountPanelState();
  const t = copy[locale];
  const href = `${base}/${locale}/account`;

  return (
    <section className="space-y-4 border-b border-line py-5">
      {state === "GUEST" ? (
        <>
          <div className="space-y-2 text-center">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-surface">
              <User aria-hidden size={28} />
            </div>
            <h3 className="text-base font-semibold leading-tight">
              {t.welcome}
            </h3>
            <p className="text-sm text-muted">{t.subtitle}</p>
          </div>

          <Link
            href={href}
            prefetch={false}
            className={`${buttonClass} btn-accent`}
          >
            {t.login}
          </Link>

          {(await isRegistrationPreviewVisible()) && (
            <div className="space-y-2">
              <Link
                href={`${href}?mode=register`}
                prefetch={false}
                className={`${buttonClass} btn-ghost`}
              >
                {t.register}
              </Link>
              <p className="text-center text-xs text-muted">
                {t.preview}
              </p>
            </div>
          )}
        </>
      ) : state === "AUTHORIZED" ? (
        <>
          <Link
            href={href}
            prefetch={false}
            className={`${buttonClass} btn-accent`}
          >
            {t.account}
          </Link>
          <AccountSignOutButton
            locale={locale}
            redirectTo={href}
            className={`${buttonClass} btn-ghost`}
          />
        </>
      ) : (
        <>
          <p className="text-center text-sm font-medium">
            {state === "EMAIL_NOT_VERIFIED" ? t.verify : t.error}
          </p>
          <Link
            href={href}
            prefetch={false}
            className={`${buttonClass} btn-ghost`}
          >
            {state === "EMAIL_NOT_VERIFIED" ? t.account : t.retry}
          </Link>
        </>
      )}
    </section>
  );
}
