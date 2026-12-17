"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  browserGuardEnv,
  createSessionGuard,
  type GuardPhase,
  type SessionState,
} from "@/lib/account-session-guard";
import type { AuthLocale } from "@/lib/i18n-auth";
import { getSignOutMessages, type SignOutMessages } from "@/lib/i18n-sign-out";

/** One guard per document; the layout starts it, personal content on any page follows it. */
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
  // Same element in both phases, so hiding for a tab switch keeps the form and its unsaved input.
  if (phase === "shown" || phase === "verifying") {
    return (
      <>
        {phase === "verifying" && status}
        <div hidden={phase === "verifying"}>{children}</div>
      </>
    );
  }
  if (phase === "checking") return status;
  return (
    <div className="space-y-4 py-12 text-center">
      <p role="alert" className="text-sm leading-relaxed">
        {t.checkFailed}
      </p>
      <button type="button" onClick={onRetry} className="btn btn-ghost min-h-12 w-full">
        {t.retry}
      </button>
    </div>
  );
}

/**
 * Personal data (name, email, address): visible only while the guard has it confirmed. Across a tab switch it is
 * hidden but kept; for the back/forward cache, another session or an unconfirmed check it is unmounted, so the
 * page holds none of it.
 */
export function PersonalContent({ locale, children }: { locale: AuthLocale; children: ReactNode }) {
  const phase = useSyncExternalStore(guard.subscribe, guard.getPhase, () => "shown" as const);
  return (
    <PersonalContentView phase={phase} t={getSignOutMessages(locale)} onRetry={() => void guard.retry()}>
      {children}
    </PersonalContentView>
  );
}
