/**
 * Keeps a signed-in page from showing personal data that may no longer belong to the current session
 * (Stage 3.8b). Fail-closed: personal content is shown only while the server confirms that the session of the
 * request is the very session the page was rendered for (an opaque view binding, lib/account-view-binding.ts).
 *
 * - Another tab signed out (BroadcastChannel / storage): personal content is unmounted at once and the page is
 *   reloaded from the server, which also drops Next.js's client cache and resets the header, the account panel
 *   and the bottom bar. A sign-out from before this document was requested is stale and ignored.
 * - Back/forward cache: on pagehide (persisted) personal content is unmounted before the page is frozen; on
 *   pageshow (persisted) it stays unmounted until the server confirms the session.
 * - Leaving the tab hides personal content (kept mounted, so unsaved input survives); coming back shows it only
 *   once the server confirms the session.
 * - Confirmed: shown. Another session (sign-out, another customer, a new sign-in): unmounted and reloaded.
 *   Unconfirmed (network error, 503, a malformed answer): unmounted, with a retry.
 *
 * Only the latest check counts; reloads are limited so a disagreeing server cannot cause a reload loop.
 * The check sends the opaque binding and receives a state name and a boolean: no token, email or id.
 */
import { hasSignedOutHere, subscribeSignedOut } from "./sign-out-client";

export type SessionState = "GUEST" | "AUTHORIZED" | "EMAIL_NOT_VERIFIED" | "LOAD_FAILED";

/**
 * shown: personal content visible. verifying: hidden but mounted while the server is asked (tab return).
 * checking: unmounted while the server is asked or the page reloads. failed: unmounted, not confirmed.
 */
export type GuardPhase = "shown" | "verifying" | "checking" | "failed";

export type SessionCheck = { state: SessionState; match: boolean };

const STATES: readonly string[] = ["GUEST", "AUTHORIZED", "EMAIL_NOT_VERIFIED"];

export const SESSION_STATE_PATH = "/api/account/session";
export const VIEW_HEADER = "x-account-view";

/** The server's view of the current session for this page, or null when it cannot be confirmed. */
export async function fetchSessionState(
  binding: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<SessionCheck | null> {
  try {
    const response = await fetchImpl(SESSION_STATE_PATH, {
      credentials: "same-origin",
      cache: "no-store",
      headers: binding ? { [VIEW_HEADER]: binding } : {},
    });
    if (!response.ok) return null;
    const { state, match } = (await response.json()) as { state?: unknown; match?: unknown };
    if (typeof state !== "string" || !STATES.includes(state) || typeof match !== "boolean") return null;
    return { state: state as SessionState, match };
  } catch {
    return null;
  }
}

/** Pages rendered in one of these states belong to a session and are guarded. */
export const isSessionBound = (state: SessionState) => state === "AUTHORIZED" || state === "EMAIL_NOT_VERIFIED";

type Listen = Pick<EventTarget, "addEventListener" | "removeEventListener">;

export type GuardEnv = {
  window: Listen;
  document: Listen & { readonly visibilityState: DocumentVisibilityState };
  /** When this document's navigation started (performance.timeOrigin), on the Date.now() clock. */
  loadedAt: number;
  /** Fetches a fresh copy of the page. Returns false when it just did so (loop protection) and did nothing. */
  reload: (userInitiated: boolean) => boolean;
  check: (binding: string | null) => Promise<SessionCheck | null>;
  subscribe: typeof subscribeSignedOut;
  signedOutHere: () => boolean;
  /** Applies a phase change synchronously (react-dom's flushSync): needed before the page is frozen or hidden. */
  flush: (apply: () => void) => void;
};

type CheckResult = "same" | "changed" | "failed";

export function createSessionGuard(getEnv: () => GuardEnv) {
  let phase: GuardPhase = "shown";
  let rendered: { state: SessionState; binding: string | null } = { state: "GUEST", binding: null };
  let leaving = false;
  /** Bumped by every check, hide and sign-out: an answer to an older check is ignored. */
  let generation = 0;
  const listeners = new Set<() => void>();
  let env: GuardEnv | null = null;

  const set = (next: GuardPhase) => {
    if (phase === next) return;
    phase = next;
    for (const listener of listeners) listener();
  };

  /** Unmount personal content and fetch a fresh page, once. */
  const leave = (userInitiated = false) => {
    set("checking");
    if (leaving) return;
    if (env!.reload(userInitiated)) leaving = true;
    else set("failed"); // reloaded a moment ago already: stop here, hidden, with a retry
  };

  const verify = async (): Promise<CheckResult> => {
    try {
      const answer = await env!.check(rendered.binding);
      if (!answer) return "failed";
      return answer.state === rendered.state && answer.match ? "same" : "changed";
    } catch {
      return "failed";
    }
  };

  /** Hidden until the server confirms the session; `keep` leaves the content mounted meanwhile. */
  const confirm = async ({ keep = false, userInitiated = false } = {}) => {
    const mine = ++generation;
    set(keep && (phase === "shown" || phase === "verifying") ? "verifying" : "checking");
    const result = await verify();
    if (leaving || mine !== generation) return;
    if (result === "same") set("shown");
    else if (result === "changed") leave(userInitiated);
    else set("failed");
  };

  /** Synchronously hide before the browser freezes or stops painting the page; in-flight answers no longer count. */
  const hide = (next: "verifying" | "checking") => {
    generation++;
    if (phase === "shown" || (next === "checking" && phase === "verifying")) env!.flush(() => set(next));
  };

  return {
    getPhase: () => phase,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Try again after a failed check (a click: may reload even right after a reload). */
    retry: () => (env && !leaving ? confirm({ userInitiated: true }) : Promise.resolve()),
    /** Starts guarding a page rendered in `state` with `binding`. Returns the cleanup. */
    start(state: SessionState, binding: string | null): () => void {
      rendered = { state, binding };
      if (!isSessionBound(state)) return () => {};
      const current = (env = getEnv());

      const onSignedOut = (at: number) => {
        if (current.signedOutHere() || at < current.loadedAt) return; // our own echo, or older than this page
        generation++;
        leave();
      };
      const onPageHide = (event: Event) => {
        if ((event as PageTransitionEvent).persisted) hide("checking");
      };
      const onPageShow = (event: Event) => {
        if ((event as PageTransitionEvent).persisted && !leaving) void confirm();
      };
      const onVisibility = () => {
        if (leaving) return;
        if (current.document.visibilityState === "hidden") hide("verifying");
        else void confirm({ keep: true });
      };

      const unsubscribe = current.subscribe(onSignedOut);
      current.window.addEventListener("pagehide", onPageHide);
      current.window.addEventListener("pageshow", onPageShow);
      current.document.addEventListener("visibilitychange", onVisibility);
      return () => {
        unsubscribe();
        current.window.removeEventListener("pagehide", onPageHide);
        current.window.removeEventListener("pageshow", onPageShow);
        current.document.removeEventListener("visibilitychange", onVisibility);
      };
    },
  };
}

export type SessionGuard = ReturnType<typeof createSessionGuard>;

const RELOAD_KEY = "the-stores-guard-reload";
/** A guard reload within this time of the last one is refused (unless clicked): no reload loops. */
export const RELOAD_PAUSE_MS = 10_000;

/** Reload unless the guard reloaded this tab moments ago. Only a timestamp is kept, in this tab's sessionStorage. */
export function reloadOnce(
  userInitiated: boolean,
  {
    storage,
    reload,
    now = Date.now(),
  }: { storage: () => Pick<Storage, "getItem" | "setItem">; reload: () => void; now?: number },
): boolean {
  try {
    const last = Number(storage().getItem(RELOAD_KEY));
    if (!userInitiated && last && now - last >= 0 && now - last < RELOAD_PAUSE_MS) return false;
    storage().setItem(RELOAD_KEY, String(now));
  } catch {
    // No sessionStorage: reload anyway; each reload still needs a new event or a failed confirmation.
  }
  reload();
  return true;
}

export const browserGuardEnv = (flush: GuardEnv["flush"]) => (): GuardEnv => ({
  window,
  document,
  loadedAt: performance.timeOrigin,
  // The pages are no-store: always a fresh copy, also with #account.
  reload: (userInitiated) =>
    reloadOnce(userInitiated, { storage: () => window.sessionStorage, reload: () => window.location.reload() }),
  check: (binding) => fetchSessionState(binding),
  subscribe: subscribeSignedOut,
  signedOutHere: hasSignedOutHere,
  flush,
});
