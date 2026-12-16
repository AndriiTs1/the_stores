"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";

const copy = {
  de: {
    title: "Ihr Konto konnte nicht geladen werden",
    description: "Beim Laden Ihres Kontos ist ein Fehler aufgetreten. Bitte versuchen Sie es erneut.",
    retry: "Erneut versuchen",
    pending: "Wird geladen...",
  },
  fr: {
    title: "Impossible de charger votre compte",
    description: "Une erreur est survenue lors du chargement de votre compte. Veuillez réessayer.",
    retry: "Réessayer",
    pending: "Chargement...",
  },
  it: {
    title: "Impossibile caricare il tuo account",
    description: "Si è verificato un errore durante il caricamento del tuo account. Riprova.",
    retry: "Riprova",
    pending: "Caricamento...",
  },
  en: {
    title: "Unable to load your account",
    description: "Something went wrong while loading your account. Please try again.",
    retry: "Try again",
    pending: "Loading...",
  },
} as const;

export function AccountLoadError({
  locale,
}: {
  locale: keyof typeof copy;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const t = copy[locale];

  function retry() {
    if (isPending) return;

    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <section
      aria-labelledby="account-access-title"
      aria-busy={isPending}
      className="space-y-6 text-center"
    >
      <div className="space-y-3">
        <h1
          id="account-access-title"
          className="text-2xl font-semibold leading-tight"
        >
          {t.title}
        </h1>
        <p className="text-sm leading-relaxed text-muted">
          {t.description}
        </p>
      </div>

      <button
        type="button"
        onClick={retry}
        disabled={isPending}
        className="btn btn-accent h-12 w-full uppercase disabled:opacity-60"
      >
        {isPending ? t.pending : t.retry}
      </button>
    </section>
  );
}
