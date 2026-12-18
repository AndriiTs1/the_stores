"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import type { AuthLocale } from "@/lib/i18n-auth";
import { getSignOutMessages, type SignOutMessages } from "@/lib/i18n-sign-out";
import {
  createSignOutAction,
  notifySignedOut,
  signOutDestination,
  type SignOutError,
} from "@/lib/sign-out-client";

/**
 * While pending the button stays focusable (aria-disabled, not disabled: a disabled button drops the keyboard focus
 * to the page, Stage 3.8d.4a) and ignores activation. It keeps the look its parent gives `disabled`: the `.btn`
 * buttons (globals.css) fade and refuse the pointer, the menu row (account-sidebar.tsx) mutes and waits.
 */
const PENDING_LOOK = { button: "cursor-not-allowed opacity-40!", menu: "cursor-wait text-muted" };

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
  const look = className.split(/\s+/).includes("btn") ? PENDING_LOOK.button : PENDING_LOOK.menu;
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={pending ? undefined : onClick}
        aria-disabled={pending || undefined}
        aria-busy={pending}
        aria-describedby={error ? errorId : undefined}
        className={pending ? `${className} ${look}` : className}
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
  // Activations before the pending state renders (a double click, Enter held down) start nothing more.
  const busy = useRef(false);

  async function onClick() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    const outcome = await signOutOnce();
    if (outcome === "signedOut") {
      notifySignedOut();
      window.location.replace(signOutDestination(redirectTo)); // stays pending until the new document loads
      return;
    }
    busy.current = false;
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
