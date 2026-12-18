/**
 * Keeps a page from showing personal data that may no longer belong to the current session (Stage 3.8b,
 * Stage 3.8d.3b). Fail-closed: personal content is shown only while the server confirms that the session of the
 * request is the very session that rendered it (an opaque view binding, lib/account-view-binding.ts).
 *
 * Every showing of personal content (a "view": one PersonalContent, one binding, one mount) needs its own
 * confirmation; nothing is inherited from another render, an earlier showing or the document's first load:
 * - Hydration: the server just rendered it, but that is no proof (the session may have changed since): its markup
 *   comes hidden and inert, and stays so (kept mounted) until the server confirms it.
 * - Client navigation, Next.js's Router Cache (back/forward restores an older render without a request) and the
 *   reconnection of effects (StrictMode, React Activity): not rendered at all until the server confirms it.
 * - A confirmation lasts CONFIRMATION_MAX_AGE_MS from when its check was sent. While the tab is visible the view
 *   is checked again every CHECK_INTERVAL_MS (± jitter) without hiding it; at the maximum age it is hidden, whether
 *   or not a check is still pending. A focus or online event checks at once, unless a check is in flight. Hidden
 *   tabs are not checked.
 * - Another session (sign-out, another customer, a new sign-in): unmounted (stale form state is destroyed) and
 *   reloaded from the server. Unconfirmed (network error, 503, a malformed answer, a timeout): hidden — kept
 *   mounted but hidden and inert if it was showing (unsaved input survives), else not rendered — with a retry;
 *   periodic checks stop until the retry. Focus/online/tab return try again in the background (still hidden, the
 *   retry offered), no sooner than a backoff counted from the last failure or automatic attempt, never cancelling
 *   a check in flight; a click always may, and cancels such an automatic attempt.
 * - Another tab signed out (BroadcastChannel / storage), back/forward cache, leaving and returning to the tab:
 *   as before (3.8b). Without both channels there is no instant cross-tab update: a visible stale page is hidden
 *   at the latest when its confirmation runs out (browser timers permitting).
 *
 * Only the latest check of a view counts (older ones are aborted and their answers ignored); reloads are limited
 * (reloadOnce) so a disagreeing server cannot cause a reload loop. The check sends the opaque binding and receives
 * a state name and a boolean: no token, email or id; it never extends the session (api/account/session).
 * Hiding is not erasing: the data stays in the browser's memory (e.g. the Router Cache) until the page reloads.
 */
import { hasSignedOutHere, subscribeSignedOut } from "./sign-out-client";

export type SessionState = "GUEST" | "AUTHORIZED" | "EMAIL_NOT_VERIFIED" | "LOAD_FAILED";

/**
 * shown: personal content visible. verifying: hidden (and inert) but mounted while the server is asked.
 * held: hidden (and inert) but mounted, not confirmed, with a retry. checking: not rendered while the server is
 * asked or the page reloads. failed: not rendered, not confirmed, with a retry.
 */
export type GuardPhase = "shown" | "verifying" | "held" | "checking" | "failed";

export type SessionCheck = { state: SessionState; match: boolean };

const STATES: readonly string[] = ["GUEST", "AUTHORIZED", "EMAIL_NOT_VERIFIED"];

export const SESSION_STATE_PATH = "/api/account/session";
export const VIEW_HEADER = "x-account-view";

/** A visible view is checked again this often (± CHECK_JITTER)… */
export const CHECK_INTERVAL_MS = 30_000;
export const CHECK_JITTER = 0.1;
/** …and hidden once its last confirmation is this old (counted from when that check was sent). */
export const CONFIRMATION_MAX_AGE_MS = 45_000;
/** A check without an answer by then counts as failed. */
export const CHECK_TIMEOUT_MS = 10_000;
/**
 * After a failure, focus/online/tab return try again no sooner than this after the failure or the last automatic
 * attempt (answered or not), doubling with each failure up to the maximum. A confirmation resets it.
 */
export const RETRY_BACKOFF_MS = 5_000;
export const RETRY_BACKOFF_MAX_MS = 60_000;

/** The server's view of the current session for this render, or null when it cannot be confirmed. */
export async function fetchSessionState(
  binding: string | null,
  fetchImpl: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<SessionCheck | null> {
  try {
    const response = await fetchImpl(SESSION_STATE_PATH, {
      credentials: "same-origin",
      cache: "no-store",
      headers: binding ? { [VIEW_HEADER]: binding } : {},
      ...(signal ? { signal } : {}),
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
type Timer = ReturnType<typeof setTimeout>;

export type GuardEnv = {
  window: Listen;
  document: Listen & { readonly visibilityState: DocumentVisibilityState };
  /** When this document's navigation started (performance.timeOrigin), on the Date.now() clock. */
  loadedAt: number;
  /** Fetches a fresh copy of the page. Returns false when it may not (loop protection) and did nothing. */
  reload: (userInitiated: boolean) => boolean;
  check: (binding: string | null, signal: AbortSignal) => Promise<SessionCheck | null>;
  subscribe: typeof subscribeSignedOut;
  signedOutHere: () => boolean;
  /** Applies a phase change synchronously (react-dom's flushSync): needed before the page is frozen or hidden. */
  flush: (apply: () => void) => void;
  now: () => number;
  setTimer: (run: () => void, ms: number) => Timer;
  clearTimer: (timer: Timer) => void;
  random: () => number;
};

type CheckResult = "same" | "changed" | "failed";

/** One showing of personal content: its own binding, phase, confirmation, check and timers. */
export type GuardView = {
  getPhase: () => GuardPhase;
  subscribe: (listener: () => void) => () => void;
  /** Starts guarding (a mount or a reconnection of effects). Returns the cleanup. */
  mount: () => () => void;
  /** Try again after a failed check (a click: may reload even right after a reload). */
  retry: () => Promise<void>;
};

type ViewState = {
  binding: string | null;
  phase: GuardPhase;
  listeners: Set<() => void>;
  mounted: boolean;
  /** Bumped by every check, hide and leave: an answer to an older check is ignored. */
  generation: number;
  pending: { controller: AbortController; timeout: Timer; sentAt: number; userInitiated: boolean } | null;
  /** When the check of the current confirmation was sent; null: not confirmed. */
  confirmedAt: number | null;
  next: Timer | null;
  expiry: Timer | null;
  /** Failed checks since the last confirmation: > 0 means unconfirmed after a failure, whatever the phase. */
  failures: number;
  /** The last failure or automatic retry: the backoff counts from here. */
  backoffFrom: number;
};

const isMounted = (phase: GuardPhase) => phase === "shown" || phase === "verifying" || phase === "held";

export function createSessionGuard(getEnv: () => GuardEnv) {
  let env: GuardEnv | null = null;
  let leaving = false;
  /** The document as the layout rendered it (header, account panel): reloaded on another session. */
  let rendered: { state: SessionState; binding: string | null } = { state: "GUEST", binding: null };
  let documentBound = false;
  let documentGeneration = 0;
  const views = new Set<ViewState>();

  const setPhase = (view: ViewState, next: GuardPhase) => {
    if (view.phase === next) return;
    view.phase = next;
    for (const listener of view.listeners) listener();
  };

  const stopTimers = (view: ViewState) => {
    if (view.next) env!.clearTimer(view.next);
    if (view.expiry) env!.clearTimer(view.expiry);
    view.next = view.expiry = null;
  };

  /** Drops the pending check: aborted, its answer no longer counts. */
  const dropPending = (view: ViewState) => {
    view.generation++;
    if (!view.pending) return;
    env!.clearTimer(view.pending.timeout);
    view.pending.controller.abort();
    view.pending = null;
  };

  /** Drops the pending check and every timer. */
  const abandon = (view: ViewState) => {
    dropPending(view);
    stopTimers(view);
  };

  const markFailed = (view: ViewState) => {
    view.failures++;
    view.backoffFrom = env!.now();
  };

  /**
   * Unmount personal content (synchronously: before the reload starts, the stale form and its state are gone) and
   * fetch a fresh page, once; if that may not happen, stay unmounted with a retry.
   */
  const leave = (userInitiated = false) => {
    for (const view of views) {
      abandon(view);
      view.confirmedAt = null;
      if (view.phase !== "checking") env!.flush(() => setPhase(view, "checking"));
    }
    if (leaving) return;
    if (env!.reload(userInitiated)) {
      leaving = true;
      return;
    }
    for (const view of views) {
      markFailed(view);
      setPhase(view, "failed");
    }
  };

  const verify = async (binding: string | null, signal: AbortSignal): Promise<CheckResult> => {
    try {
      const answer = await env!.check(binding, signal);
      if (!answer) return "failed";
      return isSessionBound(answer.state) && answer.match ? "same" : "changed";
    } catch {
      return "failed";
    }
  };

  const fail = (view: ViewState) => {
    stopTimers(view);
    view.confirmedAt = null;
    markFailed(view);
    setPhase(view, isMounted(view.phase) ? "held" : "failed");
  };

  /**
   * Asks the server about this view. `hide`: not shown meanwhile (kept mounted if it is, else not rendered);
   * without it (a periodic or focus check of a confirmed view) it stays as it is until the answer.
   */
  const check = async (view: ViewState, { hide = true, userInitiated = false } = {}): Promise<void> => {
    if (leaving || !view.mounted) return;
    // A check that keeps the view shown keeps its maximum age running: it is hidden then, whatever is pending.
    if (hide) abandon(view);
    else dropPending(view);
    const mine = view.generation;
    if (hide) setPhase(view, isMounted(view.phase) ? "verifying" : "checking");
    if (view.binding === null) return fail(view); // rendered without a binding: never confirmable
    const controller = new AbortController();
    const sentAt = env!.now();
    const timeout = env!.setTimer(() => controller.abort(), CHECK_TIMEOUT_MS);
    view.pending = { controller, sentAt, timeout, userInitiated };
    const result = await verify(view.binding, controller.signal);
    if (mine !== view.generation || leaving || !view.mounted) return;
    env!.clearTimer(view.pending!.timeout);
    view.pending = null;
    if (result === "changed") return leave(userInitiated);
    if (result === "failed" || env!.now() - sentAt >= CONFIRMATION_MAX_AGE_MS) return fail(view);
    view.confirmedAt = sentAt;
    view.failures = 0;
    setPhase(view, "shown");
    schedule(view);
  };

  /** While visible: the next check, and hiding once the confirmation is too old (whatever is pending). */
  const schedule = (view: ViewState) => {
    stopTimers(view);
    if (view.confirmedAt === null || env!.document.visibilityState === "hidden") return;
    const now = env!.now();
    const interval = CHECK_INTERVAL_MS * (1 + (env!.random() * 2 - 1) * CHECK_JITTER);
    view.next = env!.setTimer(() => {
      view.next = null;
      if (!view.pending) void check(view, { hide: false });
    }, Math.max(0, view.confirmedAt + interval - now));
    view.expiry = env!.setTimer(() => {
      view.expiry = null;
      view.confirmedAt = null;
      if (view.phase === "shown") env!.flush(() => setPhase(view, "verifying"));
      if (!view.pending) void check(view, { hide: true });
    }, Math.max(0, view.confirmedAt + CONFIRMATION_MAX_AGE_MS - now));
  };

  /**
   * After a failure, an event tries again in the background: the view keeps its phase (hidden, the retry offered),
   * at most one check in flight, no sooner than the backoff. The attempt restarts the backoff whatever becomes of it.
   */
  const retryAutomatically = (view: ViewState) => {
    if (view.pending) return;
    const backoff = Math.min(RETRY_BACKOFF_MAX_MS, RETRY_BACKOFF_MS * 2 ** (view.failures - 1));
    if (env!.now() - view.backoffFrom < backoff) return;
    view.backoffFrom = env!.now();
    void check(view, { hide: false });
  };

  /** The document as a whole (no personal content on the page): another session reloads it. */
  const checkDocument = async () => {
    const mine = ++documentGeneration;
    const result = await verify(rendered.binding, new AbortController().signal);
    if (leaving || mine !== documentGeneration) return;
    if (result === "changed") leave();
  };

  // ---- Browser events: listened to while the layout guards a session or personal content is on the page. ----
  let stopListening: (() => void) | null = null;

  const onSignedOut = (at: number) => {
    if (env!.signedOutHere() || at < env!.loadedAt) return; // our own echo, or older than this page
    documentGeneration++;
    leave();
  };
  const onPageHide = (event: Event) => {
    if (!(event as PageTransitionEvent).persisted) return;
    documentGeneration++;
    for (const view of views) {
      abandon(view);
      view.confirmedAt = null;
      env!.flush(() => setPhase(view, "checking"));
    }
  };
  const onPageShow = (event: Event) => {
    if (!(event as PageTransitionEvent).persisted || leaving) return;
    if (views.size === 0) {
      if (documentBound) void checkDocument();
      return;
    }
    for (const view of views) void check(view, { hide: true });
  };
  const onVisibility = () => {
    if (leaving) return;
    if (env!.document.visibilityState === "hidden") {
      documentGeneration++;
      for (const view of views) {
        abandon(view);
        view.confirmedAt = null;
        if (view.phase === "shown") env!.flush(() => setPhase(view, "verifying"));
        // A retry cut short: unconfirmed as before, the retry offered again.
        else if (view.failures > 0) setPhase(view, isMounted(view.phase) ? "held" : "failed");
      }
      return;
    }
    if (views.size === 0) {
      if (documentBound) void checkDocument();
      return;
    }
    for (const view of views) {
      if (view.failures > 0) retryAutomatically(view);
      else void check(view, { hide: true });
    }
  };
  /** focus / online: check now, unless a check is in flight; a confirmed view stays shown meanwhile. */
  const onActivity = () => {
    if (leaving || env!.document.visibilityState === "hidden") return;
    for (const view of views) {
      if (view.failures > 0) retryAutomatically(view);
      else if (!view.pending) void check(view, { hide: view.phase !== "shown" });
    }
  };

  const listen = () => {
    if (stopListening) return;
    const current = (env ??= getEnv());
    const unsubscribe = current.subscribe(onSignedOut);
    current.window.addEventListener("pagehide", onPageHide);
    current.window.addEventListener("pageshow", onPageShow);
    current.window.addEventListener("focus", onActivity);
    current.window.addEventListener("online", onActivity);
    current.document.addEventListener("visibilitychange", onVisibility);
    stopListening = () => {
      unsubscribe();
      current.window.removeEventListener("pagehide", onPageHide);
      current.window.removeEventListener("pageshow", onPageShow);
      current.window.removeEventListener("focus", onActivity);
      current.window.removeEventListener("online", onActivity);
      current.document.removeEventListener("visibilitychange", onVisibility);
      stopListening = null;
    };
  };
  const stopListeningIfIdle = () => {
    if (!documentBound && views.size === 0) stopListening?.();
  };

  return {
    /** Starts guarding a page rendered in `state` with `binding` (the layout). Returns the cleanup. */
    start(state: SessionState, binding: string | null): () => void {
      rendered = { state, binding };
      if (!isSessionBound(state)) return () => {};
      documentBound = true;
      listen();
      return () => {
        documentBound = false;
        documentGeneration++;
        stopListeningIfIdle();
      };
    },

    /**
     * A new showing of personal content rendered with `binding`. `hydrating`: its first render hydrates the
     * server's markup (kept mounted, hidden, until confirmed); otherwise it is not rendered until confirmed.
     * Pure until mounted (React may create and discard it).
     */
    view(binding: string | null, hydrating: boolean): GuardView {
      const view: ViewState = {
        binding,
        phase: hydrating ? "verifying" : "checking",
        listeners: new Set(),
        mounted: false,
        generation: 0,
        pending: null,
        confirmedAt: null,
        next: null,
        expiry: null,
        failures: 0,
        backoffFrom: 0,
      };
      return {
        getPhase: () => view.phase,
        subscribe(listener) {
          view.listeners.add(listener);
          return () => void view.listeners.delete(listener);
        },
        mount() {
          listen();
          view.mounted = true;
          views.add(view);
          if (leaving) setPhase(view, "checking");
          else void check(view, { hide: true });
          return () => {
            // Unmounted or disconnected (StrictMode, Activity): its confirmation ends here; shown again, it is not
            // rendered until confirmed anew. No notification: the component re-reads the phase when reconnecting.
            abandon(view);
            view.mounted = false;
            view.confirmedAt = null;
            view.phase = "checking";
            views.delete(view);
            stopListeningIfIdle();
          };
        },
        // A click: past the backoff, cancelling an automatic attempt; not again while its own check is in flight.
        retry: () =>
          view.mounted && !leaving && !view.pending?.userInitiated
            ? check(view, { hide: true, userInitiated: true })
            : Promise.resolve(),
      };
    },
  };
}

export type SessionGuard = ReturnType<typeof createSessionGuard>;

const RELOAD_KEY = "the-stores-guard-reload";
/** A guard reload within this time of the last one is refused (unless clicked): no reload loops. */
export const RELOAD_PAUSE_MS = 10_000;

/**
 * Reload, unless it is automatic and
 * - the guard reloaded this tab moments ago, or
 * - this very document is the result of a guard reload (it never reloads itself again automatically), or
 * - sessionStorage is unavailable (no way to tell; personal data stays hidden with a manual retry).
 * Only a timestamp is kept, in this tab's sessionStorage. A click always reloads.
 */
export function reloadOnce(
  userInitiated: boolean,
  {
    storage,
    reload,
    now = Date.now(),
    loadedAt = 0,
  }: { storage: () => Pick<Storage, "getItem" | "setItem">; reload: () => void; now?: number; loadedAt?: number },
): boolean {
  try {
    const last = Number(storage().getItem(RELOAD_KEY));
    if (!userInitiated && last) {
      if (now - last >= 0 && now - last < RELOAD_PAUSE_MS) return false;
      if (loadedAt - last >= 0 && loadedAt - last < RELOAD_PAUSE_MS) return false;
    }
    storage().setItem(RELOAD_KEY, String(now));
  } catch {
    if (!userInitiated) return false;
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
    reloadOnce(userInitiated, {
      storage: () => window.sessionStorage,
      reload: () => window.location.reload(),
      loadedAt: performance.timeOrigin,
    }),
  check: (binding, signal) => fetchSessionState(binding, fetch, signal),
  subscribe: subscribeSignedOut,
  signedOutHere: hasSignedOutHere,
  flush,
  now: () => Date.now(),
  setTimer: (run, ms) => setTimeout(run, ms),
  clearTimer: (timer) => clearTimeout(timer),
  random: () => Math.random(),
});
