"use client";

import { useId, useState, type ReactNode } from "react";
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
  icon,
  messageClassName = "",
  onClick,
}: {
  t: SignOutMessages;
  pending: boolean;
  error: SignOutError | null;
  errorId: string;
  className: string;
  /** Leading icon (the account menu); the label then fills the rest of the row. */
  icon?: ReactNode;
  messageClassName?: string;
  onClick?: () => void;
}) {
  const label = pending ? t.signingOut : t.signOut;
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
        {icon ? (
          <>
            {icon}
            <span className="min-w-0 flex-1 leading-snug">{label}</span>
          </>
        ) : (
          label
        )}
      </button>
      {error && (
        <p id={errorId} role="alert" className={`text-xs leading-5 text-accent ${messageClassName}`}>
          {t[error]}
        </p>
      )}
    </div>
  );
}

/** Shared by every sign-out button in the document (sidebar, panel, page): one request at a time. */
const signOutOnce = createSignOutAction();

/**
 * Customer sign-out through Better Auth's POST /api/auth/sign-out. After a confirmed sign-out the whole document
 * is replaced, so the header, the account panel and Next.js's client cache start again as a guest. Requires
 * JavaScript (owner decision, Stage 3.8).
 */
export function AccountSignOutButton({
  locale,
  redirectTo,
  className,
  icon,
  messageClassName,
}: {
  locale: AuthLocale;
  /** Same-origin path shown after signing out, e.g. /s/demo/de/account. */
  redirectTo: string;
  className: string;
  icon?: ReactNode;
  messageClassName?: string;
}) {
  const t = getSignOutMessages(locale);
  const errorId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<SignOutError | null>(null);

  async function onClick() {
    setPending(true);
    setError(null);
    const outcome = await signOutOnce();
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
      icon={icon}
      messageClassName={messageClassName}
      onClick={onClick}
    />
  );
}
