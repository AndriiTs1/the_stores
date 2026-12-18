"use client";

import { useEffect, useLayoutEffect, useReducer, useState, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { browserGuardEnv, createSessionGuard, type GuardPhase, type SessionState } from "@/lib/account-session-guard";
import type { AuthLocale } from "@/lib/i18n-auth";
import { getSignOutMessages, type SignOutMessages } from "@/lib/i18n-sign-out";

/** One guard per document; the layout starts it, personal content on any page registers its own showing. */
const guard = createSessionGuard(browserGuardEnv(flushSync));

/** In the storefront layout: guards pages rendered with a session (tab sync, back/forward cache, tab return). */
export function AccountSessionSync({ state, binding }: { state: SessionState; binding: string | null }) {
  useEffect(() => guard.start(state, binding), [state, binding]);
  return null;
}

export function PersonalContentView({
  phase,
  t,
  onRetry,
  children,
}: {
  phase: GuardPhase;
  t: SignOutMessages;
  onRetry?: () => void;
  children: ReactNode;
}) {
  const status = (
    <p role="status" className="py-12 text-center text-sm text-muted">
      {t.checking}
    </p>
  );
  const failed = (
    <div className="space-y-4 py-12 text-center">
      <p role="alert" className="text-sm leading-relaxed">
        {t.checkFailed}
      </p>
      <button type="button" onClick={onRetry} className="btn btn-ghost min-h-12 w-full">
        {t.retry}
      </button>
    </div>
  );
  // Same element while shown, verifying and held, so hiding keeps the form and its unsaved input; hidden and inert:
  // not visible, not in the accessibility tree, not focusable or editable.
  if (phase === "shown" || phase === "verifying" || phase === "held") {
    const hidden = phase !== "shown";
    return (
      <>
        {phase === "verifying" && status}
        {phase === "held" && failed}
        <div hidden={hidden} inert={hidden}>
          {children}
        </div>
      </>
    );
  }
  return phase === "checking" ? status : failed;
}

const noSubscription = () => () => {};

/**
 * Personal data (name, email, address): visible only while the server has confirmed this very showing of it
 * (lib/account-session-guard.ts). A new binding is a new showing (keyed), never inheriting a confirmation.
 */
export function PersonalContent({
  locale,
  binding,
  children,
}: {
  locale: AuthLocale;
  binding: string | null;
  children: ReactNode;
}) {
  return (
    <GuardedShowing key={binding ?? ""} locale={locale} binding={binding}>
      {children}
    </GuardedShowing>
  );
}

function GuardedShowing({
  locale,
  binding,
  children,
}: {
  locale: AuthLocale;
  binding: string | null;
  children: ReactNode;
}) {
  // True while rendering on the server and while hydrating its markup; false for a client-side mount.
  const hydrating = useSyncExternalStore(noSubscription, () => false, () => true);
  const [view] = useState(() => guard.view(binding, hydrating));
  // The server's markup is hidden too (verifying): nothing shows before hydration and the guard's confirmation.
  const phase = useSyncExternalStore(view.subscribe, view.getPhase, () => "verifying" as const);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => {
    const stop = view.mount();
    // Re-read the phase before the browser paints (a reconnection may reveal markup rendered while confirmed).
    rerender();
    return stop;
  }, [view]);
  return (
    <PersonalContentView phase={phase} t={getSignOutMessages(locale)} onRetry={() => void view.retry()}>
      {children}
    </PersonalContentView>
  );
}
