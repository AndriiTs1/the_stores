"use client";

import { useId, useState } from "react";
import type { AuthLocale } from "@/lib/i18n-auth";
import { getSignOutMessages, type SignOutMessages } from "@/lib/i18n-sign-out";
import {
  createSignOutAction,
  notifySignedOut,
  signOutDestination,
  type SignOutError,
} from "@/lib/sign-out-client";

/** The button and its message; the parent decides where it sits and how it looks (Stage 3.8b). */
export function AccountSignOutView({
  t,
  pending,
  error,
  errorId,
  className,
  onClick,
}: {
  t: SignOutMessages;
  pending: boolean;
  error: SignOutError | null;
  errorId: string;
  className: string;
  onClick?: () => void;
}) {
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        aria-busy={pending}
        aria-describedby={error ? errorId : undefined}
        className={className}
      >
        {pending ? t.signingOut : t.signOut}
      </button>
      {error && (
        <p id={errorId} role="alert" className="text-xs leading-5 text-accent">
          {t[error]}
        </p>
      )}
    </div>
  );
}

/**
 * Customer sign-out through Better Auth's POST /api/auth/sign-out. After a confirmed sign-out the whole document
 * is replaced, so the header, the account panel and Next.js's client cache start again as a guest. Requires
 * JavaScript (owner decision, Stage 3.8).
 */
export function AccountSignOutButton({
  locale,
  redirectTo,
  className,
}: {
  locale: AuthLocale;
  /** Same-origin path shown after signing out, e.g. /s/demo/de/account. */
  redirectTo: string;
  className: string;
}) {
  const t = getSignOutMessages(locale);
  const errorId = useId();
  const [signOut] = useState(() => createSignOutAction());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<SignOutError | null>(null);

  async function onClick() {
    setPending(true);
    setError(null);
    const outcome = await signOut();
    if (outcome === "signedOut") {
      notifySignedOut();
      window.location.replace(signOutDestination(redirectTo)); // stays pending until the new document loads
      return;
    }
    setPending(false);
    setError(outcome);
  }

  return (
    <AccountSignOutView
      t={t}
      pending={pending}
      error={error}
      errorId={errorId}
      className={className}
      onClick={onClick}
    />
  );
}
