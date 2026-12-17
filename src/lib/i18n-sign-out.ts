import type { AuthLocale } from "./i18n-auth";

const en = {
  signOut: "Sign out",
  signingOut: "Signing out...",
  unconfirmed: "Sign-out could not be confirmed. Please try again.",
  serviceUnavailable: "Sign-out is temporarily unavailable. Please try again later.",
  unexpected: "Unable to sign out. Please reload the page and try again.",
  connection: "No connection. Check your connection and try again.",
};

export type SignOutMessages = typeof en;

const messages = {
  de: {
    signOut: "Abmelden",
    signingOut: "Abmeldung läuft...",
    unconfirmed: "Die Abmeldung konnte nicht bestätigt werden. Bitte versuchen Sie es erneut.",
    serviceUnavailable: "Die Abmeldung ist vorübergehend nicht möglich. Bitte versuchen Sie es später erneut.",
    unexpected: "Abmeldung nicht möglich. Bitte laden Sie die Seite neu und versuchen Sie es erneut.",
    connection: "Keine Verbindung. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
  },
  fr: {
    signOut: "Se déconnecter",
    signingOut: "Déconnexion...",
    unconfirmed: "La déconnexion n’a pas pu être confirmée. Veuillez réessayer.",
    serviceUnavailable: "La déconnexion est temporairement indisponible. Veuillez réessayer plus tard.",
    unexpected: "Déconnexion impossible. Veuillez recharger la page et réessayer.",
    connection: "Aucune connexion. Vérifiez votre connexion et réessayez.",
  },
  it: {
    signOut: "Esci",
    signingOut: "Disconnessione in corso...",
    unconfirmed: "Non è stato possibile confermare la disconnessione. Riprova.",
    serviceUnavailable: "La disconnessione è temporaneamente non disponibile. Riprova più tardi.",
    unexpected: "Impossibile disconnettersi. Ricarica la pagina e riprova.",
    connection: "Nessuna connessione. Controlla la connessione e riprova.",
  },
  en,
} satisfies Record<AuthLocale, SignOutMessages>;

export function getSignOutMessages(locale: AuthLocale = "en"): SignOutMessages {
  return messages[locale];
}
