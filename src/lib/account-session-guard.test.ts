import { describe, expect, it, vi } from "vitest";
import {
  createSessionGuard,
  fetchSessionState,
  isSessionBound,
  RELOAD_PAUSE_MS,
  reloadOnce,
  SESSION_STATE_PATH,
  VIEW_HEADER,
  type GuardEnv,
  type SessionCheck,
  type SessionState,
} from "./account-session-guard";

class Target {
  listeners = new Map<string, Set<(event: Event) => void>>();
  addEventListener(type: string, listener: (event: Event) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }
  removeEventListener(type: string, listener: (event: Event) => void) {
    this.listeners.get(type)?.delete(listener);
  }
  fire(type: string, event: object = {}) {
    for (const listener of this.listeners.get(type) ?? []) listener(event as Event);
  }
  count() {
    return [...this.listeners.values()].reduce((n, set) => n + set.size, 0);
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
const BINDING = "binding-of-this-render";
const SAME: SessionCheck = { state: "AUTHORIZED", match: true };

/** A check whose answers the test hands out one by one, in any order. */
function manualCheck() {
  const pending: ((answer: SessionCheck | null) => void)[] = [];
  const check = vi.fn(() => new Promise<SessionCheck | null>((resolve) => pending.push(resolve)));
  return { check, answer: (index: number, value: SessionCheck | null) => pending[index](value) };
}

function setup({
  state = "AUTHORIZED" as SessionState,
  check = vi.fn(async (): Promise<SessionCheck | null> => SAME) as GuardEnv["check"],
  signedOutHere = false,
  reloadAllowed = true,
  subscribe = undefined as GuardEnv["subscribe"] | undefined,
} = {}) {
  const win = new Target();
  const doc = Object.assign(new Target(), { visibilityState: "visible" as DocumentVisibilityState });
  let onSignedOut: ((at: number) => void) | null = null;
  const unsubscribe = vi.fn(() => {
    onSignedOut = null;
  });
  const flush = vi.fn((apply: () => void) => apply());
  const env: GuardEnv = {
    window: win,
    document: doc,
    loadedAt: 1_000,
    reload: vi.fn(() => reloadAllowed),
    check,
    subscribe:
      subscribe ??
      ((listener) => {
        onSignedOut = listener;
        return unsubscribe;
      }),
    signedOutHere: () => signedOutHere,
    flush,
  };
  const guard = createSessionGuard(() => env);
  const phases: string[] = [];
  guard.subscribe(() => phases.push(guard.getPhase()));
  const stop = guard.start(state, BINDING);
  const leaveTab = () => {
    doc.visibilityState = "hidden";
    doc.fire("visibilitychange");
  };
  const returnToTab = () => {
    doc.visibilityState = "visible";
    doc.fire("visibilitychange");
  };
  return {
    guard,
    env,
    win,
    doc,
    stop,
    unsubscribe,
    flush,
    phases,
    leaveTab,
    returnToTab,
    signOutElsewhere: (at: number) => onSignedOut?.(at),
  };
}

describe("pages without a session", () => {
  it.each(["GUEST", "LOAD_FAILED"] as const)("%s: nothing is listened to (guest cart and checkout untouched)", (state) => {
    const { win, doc, env, guard, returnToTab } = setup({ state });
    expect(win.count() + doc.count()).toBe(0);
    win.fire("pageshow", { persisted: true });
    returnToTab();
    expect(guard.getPhase()).toBe("shown");
    expect(env.check).not.toHaveBeenCalled();
    expect(env.reload).not.toHaveBeenCalled();
  });

  it("guards AUTHORIZED and EMAIL_NOT_VERIFIED pages only", () => {
    expect((["GUEST", "AUTHORIZED", "EMAIL_NOT_VERIFIED", "LOAD_FAILED"] as const).map(isSessionBound)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });
});

describe("the page's own session", () => {
  it("sends the page's binding with every check", async () => {
    const { env, returnToTab } = setup();
    returnToTab();
    await tick();
    expect(env.check).toHaveBeenCalledWith(BINDING);
  });

  it("customer A's page, customer B signed in meanwhile: hidden and reloaded", async () => {
    const { guard, env, leaveTab, returnToTab } = setup({
      check: vi.fn(async () => ({ state: "AUTHORIZED" as const, match: false })),
    });
    leaveTab();
    returnToTab();
    await tick();
    expect(guard.getPhase()).toBe("checking");
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["signed out", { state: "GUEST", match: false }],
    ["email no longer verified", { state: "EMAIL_NOT_VERIFIED", match: true }],
    ["signed in again (a new session)", { state: "AUTHORIZED", match: false }],
  ] as const)("%s: hidden and reloaded", async (_, answer) => {
    const { guard, env, returnToTab } = setup({ check: vi.fn(async () => answer) });
    returnToTab();
    await tick();
    expect(guard.getPhase()).toBe("checking");
    expect(env.reload).toHaveBeenCalledTimes(1);
  });
});

describe("sign-out in another tab", () => {
  it("unmounts personal content at once and reloads the page", () => {
    const { guard, env, signOutElsewhere } = setup();
    signOutElsewhere(2_000);
    expect(guard.getPhase()).toBe("checking");
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it("reloads only once for repeated events (channel and storage both deliver)", () => {
    const { env, signOutElsewhere } = setup();
    signOutElsewhere(2_000);
    signOutElsewhere(2_000);
    signOutElsewhere(3_000);
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it("ignores a sign-out older than this page (stale after signing in again)", () => {
    const { guard, env, signOutElsewhere } = setup();
    signOutElsewhere(999);
    expect(guard.getPhase()).toBe("shown");
    expect(env.reload).not.toHaveBeenCalled();
  });

  it("ignores its own echo while this tab is leaving after its sign-out", () => {
    const { guard, env, signOutElsewhere } = setup({ signedOutHere: true });
    signOutElsewhere(2_000);
    expect(guard.getPhase()).toBe("shown");
    expect(env.reload).not.toHaveBeenCalled();
  });

  it("during a check: the check's late 'same' answer cannot show the content again", async () => {
    const { check, answer } = manualCheck();
    const { guard, env, returnToTab, signOutElsewhere } = setup({ check });
    returnToTab();
    signOutElsewhere(2_000);
    answer(0, SAME);
    await tick();
    expect(guard.getPhase()).toBe("checking");
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it("without BroadcastChannel and storage: the tab return still catches the sign-out", async () => {
    const { guard, env, leaveTab, returnToTab } = setup({
      subscribe: () => () => {},
      check: vi.fn(async () => ({ state: "GUEST" as const, match: false })),
    });
    leaveTab();
    returnToTab();
    await tick();
    expect(guard.getPhase()).toBe("checking");
    expect(env.reload).toHaveBeenCalledTimes(1);
  });
});

describe("returning to the tab: fail-closed", () => {
  it("leaving the tab hides the content synchronously, kept mounted (unsaved input survives)", () => {
    const { guard, flush, leaveTab, env } = setup();
    leaveTab();
    expect(flush).toHaveBeenCalledTimes(1);
    expect(guard.getPhase()).toBe("verifying");
    expect(env.check).not.toHaveBeenCalled();
  });

  it("hidden until the server confirms, then shown", async () => {
    const { check, answer } = manualCheck();
    const { guard, leaveTab, returnToTab, phases } = setup({ check });
    leaveTab();
    returnToTab();
    expect(guard.getPhase()).toBe("verifying");
    answer(0, SAME);
    await tick();
    expect(phases).toEqual(["verifying", "shown"]);
  });

  it("a visible page becoming visible again (no hidden step seen) is hidden first too", async () => {
    const { check, answer } = manualCheck();
    const { guard, returnToTab } = setup({ check });
    returnToTab();
    expect(guard.getPhase()).toBe("verifying");
    answer(0, SAME);
    await tick();
    expect(guard.getPhase()).toBe("shown");
  });

  it.each([
    ["a network error", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch")))],
    ["503 / a malformed answer (null)", vi.fn(async () => null)],
  ])("%s: unmounted as failed, no reload", async (_, check) => {
    const { guard, env, leaveTab, returnToTab } = setup({ check: check as GuardEnv["check"] });
    leaveTab();
    returnToTab();
    await tick();
    expect(guard.getPhase()).toBe("failed");
    expect(env.reload).not.toHaveBeenCalled();
  });

  it("late answers of parallel checks: only the latest counts", async () => {
    const { check, answer } = manualCheck();
    const { guard, env, leaveTab, returnToTab } = setup({ check });
    returnToTab(); // check 0
    leaveTab();
    returnToTab(); // check 1
    answer(1, null);
    await tick();
    expect(guard.getPhase()).toBe("failed");
    answer(0, SAME); // older, arrives last
    await tick();
    expect(guard.getPhase()).toBe("failed");
    expect(env.reload).not.toHaveBeenCalled();
  });

  it("an answer arriving after the tab was left again is ignored: stays hidden", async () => {
    const { check, answer } = manualCheck();
    const { guard, leaveTab, returnToTab } = setup({ check });
    returnToTab();
    leaveTab();
    answer(0, SAME);
    await tick();
    expect(guard.getPhase()).toBe("verifying");
  });

  it("retry after a failed check shows the content once confirmed", async () => {
    const answers: (SessionCheck | null)[] = [null, SAME];
    const { guard, returnToTab } = setup({ check: vi.fn(async () => answers.shift()!) });
    returnToTab();
    await tick();
    expect(guard.getPhase()).toBe("failed");
    await guard.retry();
    expect(guard.getPhase()).toBe("shown");
  });
});

describe("back/forward cache", () => {
  it("pagehide (persisted): unmounted synchronously before the page is frozen", () => {
    const { guard, win, flush } = setup();
    win.fire("pagehide", { persisted: true });
    expect(flush).toHaveBeenCalledTimes(1);
    expect(guard.getPhase()).toBe("checking");
  });

  it("pagehide after the tab was hidden: unmounted, not just hidden", () => {
    const { guard, win, leaveTab } = setup();
    leaveTab();
    win.fire("pagehide", { persisted: true });
    expect(guard.getPhase()).toBe("checking");
  });

  it("a normal unload changes nothing", () => {
    const { guard, win, flush } = setup();
    win.fire("pagehide", { persisted: false });
    win.fire("pageshow", { persisted: false });
    expect(flush).not.toHaveBeenCalled();
    expect(guard.getPhase()).toBe("shown");
  });

  it("restored: shown only after the server confirms this page's session", async () => {
    const { check, answer } = manualCheck();
    const { guard, win } = setup({ check });
    win.fire("pagehide", { persisted: true });
    win.fire("pageshow", { persisted: true });
    expect(guard.getPhase()).toBe("checking");
    answer(0, SAME);
    await tick();
    expect(guard.getPhase()).toBe("shown");
  });

  it("restored with another customer's session: stays unmounted and reloads", async () => {
    const { guard, win, env } = setup({ check: vi.fn(async () => ({ state: "AUTHORIZED" as const, match: false })) });
    win.fire("pagehide", { persisted: true });
    win.fire("pageshow", { persisted: true });
    await tick();
    expect(guard.getPhase()).toBe("checking");
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it("restored, check fails: stays unmounted as failed", async () => {
    const { guard, win, env } = setup({ check: vi.fn(async () => null) });
    win.fire("pageshow", { persisted: true });
    await tick();
    expect(guard.getPhase()).toBe("failed");
    expect(env.reload).not.toHaveBeenCalled();
  });
});

describe("no reload loops", () => {
  it("a refused reload (one just happened) stops as failed, hidden, with a retry", async () => {
    const { guard, env, returnToTab } = setup({
      reloadAllowed: false,
      check: vi.fn(async () => ({ state: "AUTHORIZED" as const, match: false })),
    });
    returnToTab();
    await tick();
    expect(env.reload).toHaveBeenCalledWith(false);
    expect(guard.getPhase()).toBe("failed");
  });

  it("a retry click may reload even right after a reload", async () => {
    const { guard, env } = setup({ check: vi.fn(async () => ({ state: "GUEST" as const, match: false })) });
    await guard.retry();
    expect(env.reload).toHaveBeenCalledWith(true);
  });

  it("reloadOnce: refuses a second automatic reload within the pause, allows clicks and later ones", () => {
    const store = new Map<string, string>();
    const storage = () => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
    const reload = vi.fn();
    expect(reloadOnce(false, { storage, reload, now: 50_000 })).toBe(true);
    expect(reloadOnce(false, { storage, reload, now: 50_000 + RELOAD_PAUSE_MS - 1 })).toBe(false);
    expect(reloadOnce(true, { storage, reload, now: 50_000 + RELOAD_PAUSE_MS - 1 })).toBe(true);
    expect(reloadOnce(false, { storage, reload, now: 50_000 + 3 * RELOAD_PAUSE_MS })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(3);
    expect([...store.values()].every((v) => /^\d+$/.test(v))).toBe(true); // a timestamp only
  });

  it("reloadOnce without sessionStorage still reloads", () => {
    const reload = vi.fn();
    const storage = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    expect(reloadOnce(false, { storage, reload })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe("lifecycle", () => {
  it("cleanup removes every listener and the tab subscription", () => {
    const { win, doc, stop, unsubscribe } = setup();
    expect(win.count()).toBe(2);
    expect(doc.count()).toBe(1);
    stop();
    expect(win.count() + doc.count()).toBe(0);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("starting again (StrictMode, new state) after cleanup listens once", () => {
    const { guard, win, doc, stop } = setup();
    stop();
    const stopAgain = guard.start("EMAIL_NOT_VERIFIED", BINDING);
    expect(win.count()).toBe(2);
    expect(doc.count()).toBe(1);
    stopAgain();
  });

  it("checks against the state and binding it was last started with", async () => {
    const { guard, env, stop, returnToTab } = setup({
      check: vi.fn(async () => ({ state: "EMAIL_NOT_VERIFIED" as const, match: true })),
    });
    stop();
    guard.start("EMAIL_NOT_VERIFIED", "new-binding");
    returnToTab();
    await tick();
    expect(env.check).toHaveBeenLastCalledWith("new-binding");
    expect(guard.getPhase()).toBe("shown");
  });

  it("retry before start does nothing", async () => {
    const guard = createSessionGuard(() => {
      throw new Error("not in a browser");
    });
    await guard.retry();
    expect(guard.getPhase()).toBe("shown");
  });
});

describe("session state check", () => {
  it("sends the binding header, same origin, uncached; returns only state and match", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ state: "AUTHORIZED", match: true }));
    expect(await fetchSessionState("salt.mac", fetchImpl)).toEqual({ state: "AUTHORIZED", match: true });
    expect(fetchImpl).toHaveBeenCalledWith(SESSION_STATE_PATH, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { [VIEW_HEADER]: "salt.mac" },
    });
  });

  it("no binding: no header", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ state: "GUEST", match: false }));
    await fetchSessionState(null, fetchImpl);
    expect(fetchImpl).toHaveBeenCalledWith(SESSION_STATE_PATH, expect.objectContaining({ headers: {} }));
  });

  it.each([
    ["503", async () => Response.json({ state: "LOAD_FAILED", match: false }, { status: 503 })],
    ["an unknown state", async () => Response.json({ state: "ADMIN", match: true })],
    ["LOAD_FAILED with 200", async () => Response.json({ state: "LOAD_FAILED", match: false })],
    ["no match field", async () => Response.json({ state: "AUTHORIZED" })],
    ["a non-boolean match", async () => Response.json({ state: "AUTHORIZED", match: "true" })],
    ["no JSON", async () => new Response("<html>", { status: 200 })],
    ["a network error", async () => Promise.reject(new TypeError("Failed to fetch"))],
  ])("%s → null (not confirmed)", async (_, fetchImpl) => {
    expect(await fetchSessionState("salt.mac", fetchImpl as typeof fetch)).toBeNull();
  });
});
