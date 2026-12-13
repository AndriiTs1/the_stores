"use client";

import { useActionState } from "react";

type State = {
  error?: "unavailable" | "status";
};

const labels = {
  de: {
    resume: "Zahlung fortsetzen",
    pending: "Zahlung wird geprüft …",
    unavailable: "Die Zahlung ist derzeit nicht verfügbar. Bitte versuchen Sie es erneut.",
    status: "Die Zahlung kann derzeit nicht fortgesetzt werden. Bitte aktualisieren Sie die Seite, um den Bestellstatus zu prüfen.",
  },
  fr: {
    resume: "Continuer le paiement",
    pending: "Vérification du paiement…",
    unavailable: "Le paiement est temporairement indisponible. Veuillez réessayer.",
    status: "Le paiement ne peut pas être poursuivi pour le moment. Actualisez la page pour vérifier le statut de la commande.",
  },
  it: {
    resume: "Continua il pagamento",
    pending: "Verifica del pagamento…",
    unavailable: "Il pagamento non è al momento disponibile. Riprova.",
    status: "Al momento non è possibile continuare il pagamento. Aggiorna la pagina per verificare lo stato dell’ordine.",
  },
  en: {
    resume: "Continue payment",
    pending: "Checking payment…",
    unavailable: "Payment is temporarily unavailable. Please try again.",
    status: "Payment cannot be continued at the moment. Refresh the page to check your order status.",
  },
} as const;

export function ResumePaymentForm({
  locale,
  action,
}: {
  locale: keyof typeof labels;
  action: (state: State) => Promise<State>;
}) {
  const [state, formAction, pending] =
    useActionState(action, {});

  const d = labels[locale];

  return (
    <form action={formAction} className="mt-6 space-y-3">
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="min-h-12 w-full rounded-lg bg-black px-5 py-3 text-sm font-semibold text-white hover:bg-neutral-800 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? d.pending : d.resume}
      </button>
      <div aria-live="polite" aria-atomic="true">
        {!pending && state.error && (
          <p className="rounded-md bg-surface px-4 py-3 text-sm text-foreground">
            {d[state.error]}
          </p>
        )}
      </div>
    </form>
  );
}
