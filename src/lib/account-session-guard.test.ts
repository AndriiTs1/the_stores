import { describe, expect, it, vi } from "vitest";
import {
  CHECK_INTERVAL_MS,
  CHECK_JITTER,
  CHECK_TIMEOUT_MS,
  CONFIRMATION_MAX_AGE_MS,
  createSessionGuard,
  fetchSessionState,
  isSessionBound,
  RELOAD_PAUSE_MS,
  reloadOnce,
  RETRY_BACKOFF_MS,
  SESSION_STATE_PATH,
  VIEW_HEADER,
  type GuardEnv,
  type GuardPhase,
  type SessionCheck,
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
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener(event as Event);
  }
  count() {
    return [...this.listeners.values()].reduce((n, set) => n + set.size, 0);
  }
}

const flushPromises = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};
const LAYOUT = "binding-of-the-layout";
const VIEW = "binding-of-this-showing";
const SAME: SessionCheck = { state: "AUTHORIZED", match: true };
const OTHER: SessionCheck = { state: "AUTHORIZED", match: false };
const GUEST: SessionCheck = { state: "GUEST", match: false };

type Pending = {
  binding: string | null;
  signal: AbortSignal;
  sentAt: number;
  answered: boolean;
  resolve: (answer: SessionCheck | null) => void;
};

/** A browser stand-in: a manual clock with timers, checks answered by the test (or automatically). */
function setup({
  answer = undefined as ((binding: string | null) => SessionCheck | null) | undefined,
  reloadAllowed = true,
  signedOutHere = false,
  random = 0.5,
} = {}) {
  const win = new Target();
  const doc = Object.assign(new Target(), { visibilityState: "visible" as DocumentVisibilityState });
  let now = 100_000;
  let seq = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  const pending: Pending[] = [];
  /** Checks sent, neither answered nor aborted. */
  const inFlight = () => pending.filter((p) => !p.answered && !p.signal.aborted).length;
  let peakInFlight = 0;
  let onSignedOut: ((at: number) => void) | null = null;
  const unsubscribe = vi.fn(() => {
    onSignedOut = null;
  });
  const check = vi.fn((binding: string | null, signal: AbortSignal) => {
    if (answer) return Promise.resolve(answer(binding));
    return new Promise<SessionCheck | null>((settle) => {
      const entry: Pending = {
        binding,
        signal,
        sentAt: now,
        answered: false,
        resolve: (value) => {
          entry.answered = true;
          settle(value);
        },
      };
      pending.push(entry);
      peakInFlight = Math.max(peakInFlight, inFlight());
      signal.addEventListener("abort", () => settle(null)); // like fetch: an aborted check rejects → null
    });
  });
  const env: GuardEnv = {
    window: win,
    document: doc,
    loadedAt: 1_000,
    reload: vi.fn(() => reloadAllowed),
    check,
    subscribe: (listener) => {
      onSignedOut = listener;
      return unsubscribe;
    },
    signedOutHere: () => signedOutHere,
    flush: vi.fn((apply: () => void) => apply()),
    now: () => now,
    setTimer: (run, ms) => {
      const id = ++seq;
      timers.set(id, { at: now + ms, run });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (timer) => void timers.delete(timer as unknown as number),
    random: () => random,
  };
  const guard = createSessionGuard(() => env);

  /** Moves the clock, running due timers in order. */
  const advance = async (ms: number) => {
    const end = now + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      timers.delete(due[0]);
      now = Math.max(now, due[1].at);
      due[1].run();
      await flushPromises();
    }
    now = end;
    await flushPromises();
  };
  const reply = async (index: number, value: SessionCheck | null) => {
    pending[index].resolve(value);
    await flushPromises();
  };
  const leaveTab = () => {
    doc.visibilityState = "hidden";
    doc.fire("visibilitychange");
  };
  const returnToTab = () => {
    doc.visibilityState = "visible";
    doc.fire("visibilitychange");
  };
  /** A mounted showing, recording every phase it goes through. */
  const show = (binding: string | null = VIEW, hydrating = false) => {
    const view = guard.view(binding, hydrating);
    const phases: GuardPhase[] = [view.getPhase()];
    view.subscribe(() => phases.push(view.getPhase()));
    const unmount = view.mount();
    return { view, phases, unmount };
  };
  return {
    guard, env, win, doc, check, pending, timers, unsubscribe, advance, reply, leaveTab, returnToTab, show,
    inFlight,
    get peakInFlight() {
      return peakInFlight;
    },
    signOutElsewhere: (at = 5_000) => onSignedOut?.(at),
    setNow: (value: number) => void (now = value),
    get now() {
      return now;
    },
  };
}

/** A showing confirmed by its first check. */
async function confirmed(options: Parameters<typeof setup>[0] = {}) {
  const t = setup(options);
  const s = t.show();
  await t.reply(0, SAME);
  expect(s.view.getPhase()).toBe("shown");
  return Object.assign(t, s);
}

const KEPT_MOUNTED: GuardPhase[] = ["shown", "verifying", "held"];

describe("layout (pages without personal content)", () => {
  it("pages without a session: no listeners, nothing checked", () => {
    const { guard, win, doc } = setup();
    guard.start("GUEST", null);
    guard.start("LOAD_FAILED", null);
    expect(win.count() + doc.count()).toBe(0);
    expect(isSessionBound("AUTHORIZED") && isSessionBound("EMAIL_NOT_VERIFIED")).toBe(true);
  });

  it("a session's page: another tab's sign-out reloads it once (repeated events, both channels)", () => {
    const { guard, env, signOutElsewhere } = setup();
    guard.start("AUTHORIZED", LAYOUT);
    signOutElsewhere();
    signOutElsewhere();
    expect(env.reload).toHaveBeenCalledTimes(1);
    expect(env.reload).toHaveBeenCalledWith(false);
  });

  it("ignores a sign-out older than the page, and its own echo", () => {
    const old = setup();
    old.guard.start("AUTHORIZED", LAYOUT);
    old.signOutElsewhere(500);
    expect(old.env.reload).not.toHaveBeenCalled();
    const echo = setup({ signedOutHere: true });
    echo.guard.start("AUTHORIZED", LAYOUT);
    echo.signOutElsewhere();
    expect(echo.env.reload).not.toHaveBeenCalled();
  });

  it("tab return and back/forward restore check the layout's binding; another session reloads", async () => {
    const { guard, env, check, returnToTab, win } = setup({ answer: () => OTHER });
    guard.start("AUTHORIZED", LAYOUT);
    returnToTab();
    await flushPromises();
    expect(check).toHaveBeenLastCalledWith(LAYOUT, expect.any(AbortSignal));
    expect(env.reload).toHaveBeenCalledTimes(1);
    win.fire("pageshow", { persisted: true });
    await flushPromises();
    expect(env.reload).toHaveBeenCalledTimes(1); // leaving already
  });

  it("no periodic checks on pages without personal content", async () => {
    const { guard, check, advance } = setup({ answer: () => SAME });
    guard.start("AUTHORIZED", LAYOUT);
    await advance(10 * 60_000);
    expect(check).not.toHaveBeenCalled();
  });

  it("cleanup removes every listener and the tab subscription; restarting (StrictMode) listens once", () => {
    const { guard, win, doc, unsubscribe } = setup();
    const stop = guard.start("AUTHORIZED", LAYOUT);
    expect(win.count()).toBe(4); // pagehide, pageshow, focus, online
    expect(doc.count()).toBe(1);
    stop();
    expect(win.count() + doc.count()).toBe(0);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    const again = guard.start("EMAIL_NOT_VERIFIED", LAYOUT);
    expect(win.count()).toBe(4);
    again();
  });
});

describe("each showing needs its own confirmation", () => {
  it("client mount (navigation, Router Cache): not rendered until confirmed, then shown", async () => {
    const { show, reply, check } = setup();
    const { view, phases } = show();
    expect(phases[0]).toBe("checking");
    expect(check).toHaveBeenCalledWith(VIEW, expect.any(AbortSignal));
    await reply(0, SAME);
    expect(view.getPhase()).toBe("shown");
  });

  it("client mount of another session's render (A's Account from the Router Cache, B signed in): never rendered, reloaded", async () => {
    const { show, reply, env } = setup();
    const { phases } = show();
    await reply(0, OTHER);
    expect(phases).toEqual(["checking"]);
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it("client mount, check fails: not rendered, failed with a retry", async () => {
    const { show, reply, env } = setup();
    const { view, phases } = show();
    await reply(0, null);
    expect(view.getPhase()).toBe("failed");
    expect(phases).not.toContain("shown");
    expect(env.reload).not.toHaveBeenCalled();
  });

  it("hydration is no proof: kept mounted but hidden until the server confirms", async () => {
    const { show, reply, check } = setup();
    const { view, phases } = show(VIEW, true);
    expect(phases[0]).toBe("verifying");
    expect(check).toHaveBeenCalledTimes(1);
    await reply(0, SAME);
    expect(view.getPhase()).toBe("shown");
  });

  it("session changed between the server render and hydration: unmounted and reloaded", async () => {
    const { show, reply, env } = setup();
    const { phases } = show(VIEW, true);
    await reply(0, GUEST);
    expect(phases).toEqual(["verifying", "checking"]);
    expect(env.reload).toHaveBeenCalledTimes(1);
  });

  it("an earlier showing's confirmation is not inherited: the same binding mounted again is checked again", async () => {
    const t = await confirmed();
    t.unmount();
    const again = t.show(VIEW);
    expect(again.phases[0]).toBe("checking");
    expect(t.check).toHaveBeenCalledTimes(2);
  });

  it("another binding (a new render) is a new showing with its own check", async () => {
    const t = await confirmed();
    const other = t.show("binding-of-a-new-render");
    expect(other.view.getPhase()).toBe("checking");
    expect(t.check).toHaveBeenLastCalledWith("binding-of-a-new-render", expect.any(AbortSignal));
    expect(t.view.getPhase()).toBe("shown"); // the first is not affected
  });

  it("reconnected effects (Activity, StrictMode): the same showing is not rendered until confirmed anew", async () => {
    const t = await confirmed();
    t.unmount(); // disconnected: no notification, the component re-reads the phase
    expect(t.view.getPhase()).toBe("checking");
    t.view.mount();
    expect(t.view.getPhase()).toBe("checking");
    await t.reply(1, SAME);
    expect(t.view.getPhase()).toBe("shown");
  });

  it("StrictMode (mount, cleanup, mount): the first check is aborted, its late answer ignored", async () => {
    const { guard, pending, reply, env } = setup();
    const view = guard.view(VIEW, true);
    view.mount()();
    view.mount();
    expect(pending[0].signal.aborted).toBe(true);
    await reply(0, OTHER); // late, from the discarded mount
    expect(env.reload).not.toHaveBeenCalled();
    await reply(1, SAME);
    expect(view.getPhase()).toBe("shown");
  });

  it("a showing without a binding is never confirmable: failed, nothing asked", () => {
    const { show, check } = setup();
    expect(show(null).view.getPhase()).toBe("failed");
    expect(check).not.toHaveBeenCalled();
  });

  it("parallel checks: only the latest counts, older ones are aborted", async () => {
    const t = setup();
    const { view } = t.show();
    t.returnToTab(); // a second check while the first is pending
    expect(t.pending[0].signal.aborted).toBe(true);
    await t.reply(1, SAME);
    await t.reply(0, OTHER);
    expect(view.getPhase()).toBe("shown");
    expect(t.env.reload).not.toHaveBeenCalled();
  });

  it("an answer arriving after the tab was left is ignored: stays hidden", async () => {
    const t = await confirmed();
    t.returnToTab();
    t.leaveTab();
    await t.reply(1, SAME);
    expect(t.view.getPhase()).toBe("verifying");
  });

  it("the check sends this showing's binding, not the layout's", () => {
    const { guard, show, check } = setup();
    guard.start("AUTHORIZED", LAYOUT);
    show();
    expect(check).toHaveBeenCalledWith(VIEW, expect.any(AbortSignal));
    expect(check).not.toHaveBeenCalledWith(LAYOUT, expect.anything());
  });
});

describe("a visible confirmed showing: periodic checks and the maximum age", () => {
  it("checked again every interval without being hidden; stays shown on 'same'", async () => {
    const t = await confirmed();
    await t.advance(CHECK_INTERVAL_MS);
    expect(t.check).toHaveBeenCalledTimes(2);
    expect(t.view.getPhase()).toBe("shown");
    await t.reply(1, SAME);
    await t.advance(CHECK_INTERVAL_MS);
    expect(t.check).toHaveBeenCalledTimes(3);
    expect(t.phases).toEqual(["checking", "shown"]);
  });

  it("jitter stays within ±10 %, and a check plus its timeout ends before the maximum age", async () => {
    for (const random of [0, 1]) {
      const t = await confirmed({ random });
      const at = CHECK_INTERVAL_MS * (1 + (random * 2 - 1) * CHECK_JITTER);
      await t.advance(at - 1);
      expect(t.check).toHaveBeenCalledTimes(1);
      await t.advance(1);
      expect(t.check).toHaveBeenCalledTimes(2);
      expect(at + CHECK_TIMEOUT_MS).toBeLessThanOrEqual(CONFIRMATION_MAX_AGE_MS);
    }
  });

  it("another session found by a periodic check: unmounted at once (stale form destroyed) and reloaded", async () => {
    const t = await confirmed();
    await t.advance(CHECK_INTERVAL_MS);
    await t.reply(1, OTHER);
    expect(t.view.getPhase()).toBe("checking");
    expect(t.env.reload).toHaveBeenCalledTimes(1);
  });

  it("maximum age with a hanging check: hidden at MAX whatever is pending, the timeout not added", async () => {
    const t = await confirmed({ random: 1 }); // the periodic check is sent 33 s after the confirmation
    await t.advance(CHECK_INTERVAL_MS * (1 + CHECK_JITTER));
    expect(t.pending).toHaveLength(2);
    // Its timeout throttled (a busy or backgrounded timer queue): the check hangs past the maximum age.
    const timeout = [...t.timers.entries()].find(([, timer]) => timer.at === t.pending[1].sentAt + CHECK_TIMEOUT_MS);
    t.timers.delete(timeout![0]);
    t.win.fire("focus"); // does not replace the check in flight
    expect(t.pending).toHaveLength(2);
    await t.advance(CONFIRMATION_MAX_AGE_MS - CHECK_INTERVAL_MS * (1 + CHECK_JITTER) - 1);
    expect(t.view.getPhase()).toBe("shown");
    await t.advance(1);
    expect(t.view.getPhase()).toBe("verifying"); // at exactly MAX, the check still pending
    expect(t.inFlight()).toBe(1);
    await t.reply(1, SAME); // a late 'same': counted from when it was sent (33 s), shown until 33 + 45 s
    expect(t.view.getPhase()).toBe("shown");
  });

  it("sending checks never extends the confirmation: repeated focus with hanging checks", async () => {
    const t = await confirmed();
    const confirmedAt = t.now;
    let hiddenAt: number | null = null;
    for (let i = 0; i < 30; i++) {
      await t.advance(2_000);
      t.win.fire("focus");
      if (hiddenAt === null && t.view.getPhase() !== "shown") hiddenAt = t.now - confirmedAt;
    }
    expect(hiddenAt).not.toBeNull();
    expect(hiddenAt!).toBeLessThanOrEqual(CONFIRMATION_MAX_AGE_MS);
    expect(t.view.getPhase()).not.toBe("shown"); // nothing answered: never shown again
    expect(t.peakInFlight).toBe(1);
  });

  it("a 'same' answer to a check sent longer than the maximum age ago does not show it", async () => {
    const t = await confirmed();
    t.win.fire("focus");
    const index = t.pending.length - 1;
    t.timers.clear(); // the clock jumps (a suspended machine): no timer ran
    t.setNow(t.now + CONFIRMATION_MAX_AGE_MS);
    await t.reply(index, SAME);
    expect(t.view.getPhase()).toBe("held");
  });

  it("network lost: hidden but kept mounted (held), periodic checks stop until the retry", async () => {
    const t = await confirmed();
    await t.advance(CHECK_INTERVAL_MS);
    await t.reply(1, null);
    expect(t.view.getPhase()).toBe("held");
    await t.advance(10 * 60_000);
    expect(t.check).toHaveBeenCalledTimes(2);
    expect(t.timers.size).toBe(0);
    const retry = t.view.retry();
    expect(t.view.getPhase()).toBe("verifying");
    await t.reply(2, SAME);
    await retry;
    expect(t.view.getPhase()).toBe("shown");
    expect(t.phases.slice(1).every((p) => KEPT_MOUNTED.includes(p))).toBe(true); // unsaved input never unmounted
    await t.advance(CHECK_INTERVAL_MS);
    expect(t.check).toHaveBeenCalledTimes(4); // periodic checks resumed
  });

  it("a failed retry stays held: no reload, no new cycle", async () => {
    const t = await confirmed();
    await t.advance(CHECK_INTERVAL_MS);
    await t.reply(1, null);
    void t.view.retry();
    await t.reply(2, null);
    expect(t.view.getPhase()).toBe("held");
    await t.advance(10 * 60_000);
    expect(t.check).toHaveBeenCalledTimes(3);
    expect(t.env.reload).not.toHaveBeenCalled();
  });

  it("a timeout counts as a failure", async () => {
    const t = setup();
    const { view } = t.show();
    await t.advance(CHECK_TIMEOUT_MS);
    expect(t.pending[0].signal.aborted).toBe(true);
    expect(view.getPhase()).toBe("failed");
  });

  it("focus and online check at once, staying shown meanwhile", async () => {
    const t = await confirmed();
    await t.advance(5_000);
    t.win.fire("focus");
    expect(t.check).toHaveBeenCalledTimes(2);
    expect(t.view.getPhase()).toBe("shown");
    await t.reply(1, SAME);
    await t.advance(5_000);
    t.win.fire("online");
    expect(t.check).toHaveBeenCalledTimes(3);
    await t.reply(2, OTHER);
    expect(t.view.getPhase()).toBe("checking");
  });

  it("focus with a tab return asks once", async () => {
    const t = await confirmed();
    t.returnToTab();
    t.win.fire("focus");
    expect(t.check).toHaveBeenCalledTimes(2);
  });

  it("after a failure, focus/online/tab return try again only after the backoff", async () => {
    const t = setup();
    t.show();
    await t.reply(0, null);
    t.win.fire("focus");
    t.returnToTab();
    expect(t.check).toHaveBeenCalledTimes(1);
    await t.advance(RETRY_BACKOFF_MS);
    t.win.fire("online");
    expect(t.check).toHaveBeenCalledTimes(2);
    await t.reply(1, null);
    await t.advance(RETRY_BACKOFF_MS);
    t.win.fire("focus");
    expect(t.check).toHaveBeenCalledTimes(2); // doubled: 10 s now
    await t.advance(RETRY_BACKOFF_MS);
    t.win.fire("focus");
    expect(t.check).toHaveBeenCalledTimes(3);
  });

  it("no timers or requests pile up over many cycles; unmounting clears everything", async () => {
    const t = await confirmed();
    for (let i = 0; i < 20; i++) {
      await t.advance(CHECK_INTERVAL_MS);
      t.win.fire("focus");
      await t.reply(t.pending.length - 1, SAME);
      expect(t.timers.size).toBeLessThanOrEqual(2);
    }
    t.unmount();
    expect(t.timers.size).toBe(0);
  });
});

describe("after a failure: automatic retries in the background, limited by the backoff", () => {
  /** A showing that was shown, then lost the network: held (kept mounted, hidden, retry offered). */
  async function held(options: Parameters<typeof setup>[0] = {}) {
    const t = await confirmed(options);
    await t.advance(CHECK_INTERVAL_MS);
    await t.reply(1, null);
    expect(t.view.getPhase()).toBe("held");
    return Object.assign(t, { failedAt: t.now, phasesBefore: t.phases.length });
  }
  const phasesSince = (t: Awaited<ReturnType<typeof held>>) => t.phases.slice(t.phasesBefore);
  const sentTimes = (t: Awaited<ReturnType<typeof held>>) => t.pending.slice(2).map((p) => p.sentAt);

  it("P1: frequent focus with a hanging check: one automatic attempt, not cancelled, phase unchanged", async () => {
    const t = await held();
    await t.advance(RETRY_BACKOFF_MS);
    t.win.fire("focus");
    expect(t.pending).toHaveLength(3);
    for (let i = 0; i < 6; i++) {
      await t.advance(1_500);
      t.win.fire("focus");
    }
    expect(t.pending).toHaveLength(3); // nothing cancelled for a new one
    expect(t.pending[2].signal.aborted).toBe(false);
    expect(t.view.getPhase()).toBe("held"); // still hidden, the retry offered throughout
    for (let i = 0; i < 14; i++) {
      await t.advance(1_500);
      t.win.fire("focus");
    }
    // Over 30 s: the attempt timed out at 15 s (a failure: 10 s backoff from then); the first focus after 25 s.
    const times = sentTimes(t).map((at) => at - t.failedAt);
    expect(times).toEqual([5_000, 26_000]);
    expect(times[1] - (5_000 + CHECK_TIMEOUT_MS)).toBeGreaterThanOrEqual(2 * RETRY_BACKOFF_MS);
    expect(t.peakInFlight).toBe(1);
    expect(phasesSince(t)).toEqual([]); // never left "held": unsaved input kept, retry always offered
  });

  it("P2: many tab switches: no request per switch, the backoff counts from the last attempt", async () => {
    const t = await held();
    for (let i = 0; i < 10; i++) {
      await t.advance(1_000);
      t.leaveTab();
      await t.advance(1_000);
      t.returnToTab();
      expect(t.view.getPhase()).toBe("held");
    }
    const times = sentTimes(t);
    expect(times.length).toBeLessThanOrEqual(4); // 20 s, a 5 s backoff
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(RETRY_BACKOFF_MS);
    expect(t.peakInFlight).toBe(1);
    expect(phasesSince(t)).toEqual([]);
  });

  it("P3: leaving the tab during an automatic attempt and returning within the backoff: the retry is offered", async () => {
    const t = await held();
    await t.advance(RETRY_BACKOFF_MS);
    t.win.fire("focus");
    t.leaveTab();
    expect(t.pending[2].signal.aborted).toBe(true);
    await t.advance(500);
    t.returnToTab();
    expect(t.pending).toHaveLength(3);
    expect(t.view.getPhase()).toBe("held");
    void t.view.retry(); // a click: past the backoff
    expect(t.pending).toHaveLength(4);
    expect(t.view.getPhase()).toBe("verifying");
    await t.reply(3, SAME);
    expect(t.view.getPhase()).toBe("shown");
  });

  it("frequent online and visibilitychange events: at most one check in flight, spaced by the backoff", async () => {
    const t = await held();
    for (let i = 0; i < 100; i++) {
      await t.advance(200);
      t.win.fire("online");
      t.doc.fire("visibilitychange"); // still visible
    }
    const times = sentTimes(t);
    expect(times[0] - t.failedAt).toBe(RETRY_BACKOFF_MS);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(RETRY_BACKOFF_MS);
    expect(times.length).toBeLessThanOrEqual(2); // 20 s: one attempt, its 10 s timeout, a 10 s backoff
    expect(t.peakInFlight).toBe(1);
  });

  it("focus, online and a tab return at once: one request", async () => {
    const t = await held();
    await t.advance(RETRY_BACKOFF_MS);
    t.leaveTab();
    t.returnToTab();
    t.win.fire("focus");
    t.win.fire("online");
    expect(t.pending).toHaveLength(3);
    expect(t.inFlight()).toBe(1);
  });

  it("several events at once on a confirmed showing: one request", async () => {
    const t = await confirmed();
    await t.advance(5_000);
    t.win.fire("focus");
    t.win.fire("online");
    t.win.fire("focus");
    expect(t.check).toHaveBeenCalledTimes(2);
    expect(t.pending[1].signal.aborted).toBe(false);
  });

  it("a cancelled attempt does not reset the backoff (nor count as a failure)", async () => {
    const t = setup({ answer: () => null });
    const s = t.show();
    await flushPromises(); // failure 1: 5 s
    for (const wait of [5_000, 10_000]) {
      await t.advance(wait);
      t.win.fire("focus");
      await flushPromises();
    }
    expect(t.check).toHaveBeenCalledTimes(3); // failures 3: 20 s now
    t.env.check = vi.fn(() => new Promise<SessionCheck | null>(() => {})); // the next one hangs
    await t.advance(20_000);
    t.win.fire("focus");
    expect(t.env.check).toHaveBeenCalledTimes(1);
    t.leaveTab(); // cancels it
    t.returnToTab();
    await t.advance(19_999);
    t.win.fire("focus");
    expect(t.env.check).toHaveBeenCalledTimes(1); // still 20 s, from the cancelled attempt
    await t.advance(1);
    t.win.fire("focus");
    expect(t.env.check).toHaveBeenCalledTimes(2);
    expect(s.view.getPhase()).toBe("failed");
  });

  it("the backoff doubles with each failure up to 60 s", async () => {
    const t = setup({ answer: () => null });
    t.show();
    await flushPromises();
    const times: number[] = [t.now];
    for (let i = 0; i < 360; i++) {
      await t.advance(1_000);
      const before = t.check.mock.calls.length;
      t.win.fire("focus");
      await flushPromises();
      if (t.check.mock.calls.length > before) times.push(t.now);
    }
    const gaps = times.slice(1).map((at, i) => at - times[i]);
    expect(gaps.slice(0, 7)).toEqual([5_000, 10_000, 20_000, 40_000, 60_000, 60_000, 60_000]);
  });

  it("a confirmation resets the backoff", async () => {
    let answer: SessionCheck | null = null;
    const t = setup({ answer: () => answer });
    const s = t.show();
    await flushPromises();
    for (const wait of [5_000, 10_000, 20_000]) {
      await t.advance(wait);
      t.win.fire("focus");
      await flushPromises();
    }
    expect(t.check).toHaveBeenCalledTimes(4); // failures 4: 40 s now
    answer = SAME;
    await t.advance(40_000);
    t.win.fire("focus");
    await flushPromises();
    expect(s.view.getPhase()).toBe("shown");
    answer = null;
    await t.advance(CHECK_INTERVAL_MS); // the periodic check fails: held, failure 1
    expect(s.view.getPhase()).toBe("held");
    const failures = t.check.mock.calls.length;
    await t.advance(RETRY_BACKOFF_MS);
    t.win.fire("focus");
    await flushPromises();
    expect(t.check).toHaveBeenCalledTimes(failures + 1); // 5 s again
  });

  it("periodic checks stay stopped while held, whatever the automatic attempts", async () => {
    const t = await held();
    await t.advance(10 * 60_000);
    expect(t.pending).toHaveLength(2);
    expect(t.timers.size).toBe(0);
  });

  it("a click during an automatic attempt cancels it and checks at once; the late answer is ignored", async () => {
    const t = await held();
    await t.advance(RETRY_BACKOFF_MS);
    t.win.fire("focus");
    const automatic = t.pending[2];
    const retry = t.view.retry();
    expect(automatic.signal.aborted).toBe(true);
    expect(t.pending).toHaveLength(4);
    expect(t.inFlight()).toBe(1);
    automatic.resolve(OTHER); // a late answer to the cancelled attempt: no reload, no change
    await flushPromises();
    expect(t.env.reload).not.toHaveBeenCalled();
    expect(t.view.getPhase()).toBe("verifying");
    await t.reply(3, SAME);
    await retry;
    expect(t.view.getPhase()).toBe("shown");
    expect(t.phases.slice(1).every((p) => KEPT_MOUNTED.includes(p))).toBe(true); // unsaved input never unmounted
  });

  it("repeated clicks: one request while the first is in flight; a later click asks again", async () => {
    const t = await held();
    void t.view.retry();
    for (let i = 0; i < 5; i++) void t.view.retry();
    expect(t.pending).toHaveLength(3);
    expect(t.peakInFlight).toBe(1);
    await t.reply(2, null);
    expect(t.view.getPhase()).toBe("held");
    void t.view.retry(); // a click ignores the backoff
    expect(t.pending).toHaveLength(4);
  });

  it("an automatic attempt finding another session: unmounted (stale form destroyed) and reloaded", async () => {
    const t = await held();
    await t.advance(RETRY_BACKOFF_MS);
    t.win.fire("focus");
    await t.reply(2, OTHER);
    expect(t.view.getPhase()).toBe("checking");
    expect(t.env.reload).toHaveBeenCalledWith(false);
  });

  it("another session with the reload refused: no loop, attempts spaced by the growing backoff", async () => {
    const t = setup({ answer: () => OTHER, reloadAllowed: false });
    const s = t.show();
    await flushPromises();
    for (let i = 0; i < 600; i++) {
      await t.advance(1_000);
      t.win.fire("focus");
      await flushPromises();
    }
    // 10 minutes: 5 + 10 + 20 + 40 s, then one a minute.
    expect(t.check.mock.calls.length).toBeLessThanOrEqual(14);
    expect(t.env.reload).toHaveBeenCalledTimes(t.check.mock.calls.length); // each one refused by reloadOnce
    expect(s.view.getPhase()).toBe("failed");
  });
});

describe("tab switching", () => {
  it("leaving the tab hides synchronously (kept mounted) and stops the timers; nothing is asked while hidden", async () => {
    const t = await confirmed();
    t.leaveTab();
    expect(t.view.getPhase()).toBe("verifying");
    expect(t.env.flush).toHaveBeenCalled();
    expect(t.timers.size).toBe(0);
    await t.advance(10 * 60_000);
    expect(t.check).toHaveBeenCalledTimes(1);
  });

  it("return after the maximum age: hidden until confirmed, unsaved input never unmounted", async () => {
    const t = await confirmed();
    t.leaveTab();
    await t.advance(5 * 60_000);
    t.returnToTab();
    expect(t.view.getPhase()).toBe("verifying");
    await t.reply(1, SAME);
    expect(t.view.getPhase()).toBe("shown");
    expect(t.phases.slice(1).every((p) => KEPT_MOUNTED.includes(p))).toBe(true);
  });

  it("return, another session: unmounted and reloaded", async () => {
    const t = await confirmed();
    t.leaveTab();
    t.returnToTab();
    await t.reply(1, OTHER);
    expect(t.view.getPhase()).toBe("checking");
    expect(t.env.reload).toHaveBeenCalledTimes(1);
  });
});

describe("back/forward cache and sign-out elsewhere", () => {
  it("pagehide (persisted): unmounted synchronously; pageshow: not rendered until confirmed", async () => {
    const t = await confirmed();
    t.win.fire("pagehide", { persisted: true });
    expect(t.view.getPhase()).toBe("checking");
    expect(t.timers.size).toBe(0);
    t.win.fire("pageshow", { persisted: true });
    expect(t.view.getPhase()).toBe("checking");
    await t.reply(1, SAME);
    expect(t.view.getPhase()).toBe("shown");
  });

  it("a normal unload changes nothing", async () => {
    const t = await confirmed();
    t.win.fire("pagehide", { persisted: false });
    expect(t.view.getPhase()).toBe("shown");
  });

  it("another tab signs out: unmounted at once and reloaded; a pending 'same' cannot show it again", async () => {
    const t = await confirmed();
    t.returnToTab();
    t.signOutElsewhere();
    expect(t.view.getPhase()).toBe("checking");
    expect(t.env.reload).toHaveBeenCalledTimes(1);
    await t.reply(1, SAME);
    expect(t.view.getPhase()).toBe("checking");
  });
});

describe("no reload loops", () => {
  it("persistent match=false with the reload refused: failed, no timers, no more reloads or checks over time", async () => {
    const t = setup({ answer: () => OTHER, reloadAllowed: false });
    const { view } = t.show();
    await flushPromises();
    expect(view.getPhase()).toBe("failed");
    expect(t.env.reload).toHaveBeenCalledTimes(1);
    await t.advance(10 * 60_000);
    expect(t.env.reload).toHaveBeenCalledTimes(1);
    expect(t.check).toHaveBeenCalledTimes(1);
  });

  it("persistent match=false: focus events are held back by the backoff", async () => {
    const t = setup({ answer: () => OTHER, reloadAllowed: false });
    t.show();
    await flushPromises();
    for (let i = 0; i < 10; i++) t.win.fire("focus");
    await flushPromises();
    expect(t.check).toHaveBeenCalledTimes(1);
  });

  it("persistent 503: failed, never a reload", async () => {
    const t = setup({ answer: () => null });
    t.show();
    await flushPromises();
    await t.advance(10 * 60_000);
    t.win.fire("focus");
    await flushPromises();
    expect(t.env.reload).not.toHaveBeenCalled();
  });

  it("several showings and parallel checks reload once", async () => {
    const t = setup({ answer: () => OTHER });
    t.show();
    t.show("second-binding");
    await flushPromises();
    expect(t.env.reload).toHaveBeenCalledTimes(1);
  });

  it("a retry click may reload even when automatic reloads are refused", async () => {
    const t = setup({ answer: () => OTHER, reloadAllowed: false });
    const { view } = t.show();
    await flushPromises();
    await view.retry();
    expect(t.env.reload).toHaveBeenLastCalledWith(true);
  });

  it("retry before mounting does nothing", async () => {
    const { guard, check } = setup();
    await guard.view(VIEW, false).retry();
    expect(check).not.toHaveBeenCalled();
  });

  const memory = () => {
    const store = new Map<string, string>();
    return {
      store,
      storage: () => ({ getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }),
    };
  };

  it("reloadOnce: refuses a second automatic reload within the pause, allows clicks and later ones", () => {
    const { store, storage } = memory();
    const reload = vi.fn();
    expect(reloadOnce(false, { storage, reload, now: 50_000 })).toBe(true);
    expect(reloadOnce(false, { storage, reload, now: 50_000 + RELOAD_PAUSE_MS - 1 })).toBe(false);
    expect(reloadOnce(true, { storage, reload, now: 50_000 + RELOAD_PAUSE_MS - 1 })).toBe(true);
    expect(reloadOnce(false, { storage, reload, now: 50_000 + 3 * RELOAD_PAUSE_MS })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(3);
    expect([...store.values()].every((v) => /^\d+$/.test(v))).toBe(true); // a timestamp only
  });

  it("reloadOnce: a document made by a guard reload never reloads itself automatically", () => {
    const { storage } = memory();
    const reload = vi.fn();
    expect(reloadOnce(false, { storage, reload, now: 50_000, loadedAt: 40_000 })).toBe(true);
    // The new document started right after that reload; its own automatic reload, even much later, is refused.
    const loadedAt = 50_300;
    expect(reloadOnce(false, { storage, reload, now: loadedAt + 30 * 60_000, loadedAt })).toBe(false);
    expect(reloadOnce(true, { storage, reload, now: loadedAt + 30 * 60_000, loadedAt })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("reloadOnce: a document loaded normally later may reload once", () => {
    const { storage } = memory();
    const reload = vi.fn();
    reloadOnce(false, { storage, reload, now: 50_000 });
    expect(reloadOnce(false, { storage, reload, now: 200_000, loadedAt: 150_000 })).toBe(true);
  });

  it("reloadOnce without sessionStorage: no automatic reload; a click still reloads", () => {
    const reload = vi.fn();
    const storage = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    expect(reloadOnce(false, { storage, reload })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(reloadOnce(true, { storage, reload })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("reloadOnce when storing fails (quota, blocked writes): no automatic reload", () => {
    const reload = vi.fn();
    const storage = () => ({
      getItem: () => null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    });
    expect(reloadOnce(false, { storage, reload })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("lifecycle", () => {
  it("the last showing unmounted (layout not guarding): every listener and timer removed", async () => {
    const t = await confirmed();
    expect(t.win.count()).toBe(4);
    t.unmount();
    expect(t.win.count() + t.doc.count()).toBe(0);
    expect(t.timers.size).toBe(0);
    expect(t.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("personal content works on a page whose layout rendered a guest (signed in elsewhere meanwhile)", async () => {
    const { guard, show, reply } = setup();
    guard.start("GUEST", null);
    const { view } = show();
    await reply(0, SAME);
    expect(view.getPhase()).toBe("shown");
  });
});

describe("session state check", () => {
  it("sends the binding header, same origin, uncached, with the abort signal; returns only state and match", async () => {
    const fetchImpl = vi.fn(async () => Response.json({ state: "AUTHORIZED", match: true }));
    const signal = new AbortController().signal;
    expect(await fetchSessionState("salt.mac", fetchImpl, signal)).toEqual({ state: "AUTHORIZED", match: true });
    expect(fetchImpl).toHaveBeenCalledWith(SESSION_STATE_PATH, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { [VIEW_HEADER]: "salt.mac" },
      signal,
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
    ["an abort", async () => Promise.reject(new DOMException("aborted", "AbortError"))],
  ])("%s → null (not confirmed)", async (_, fetchImpl) => {
    expect(await fetchSessionState("salt.mac", fetchImpl as typeof fetch)).toBeNull();
  });
});
