import { describe, expect, it, vi } from "vitest";
import {
  AUTH_CHANNEL,
  AUTH_STORAGE_KEY,
  classifySignOutStatus,
  createSignOutAction,
  hasSignedOutHere,
  notifySignedOut,
  requestSignOut,
  signOutDestination,
  subscribeSignedOut,
  type SignOutOutcome,
} from "./sign-out-client";

describe("sign-out response classification", () => {
  it.each([
    [200, "signedOut"],
    [204, "signedOut"],
    [503, "unconfirmed"],
    [500, "serviceUnavailable"],
    [502, "serviceUnavailable"],
    [504, "serviceUnavailable"],
    [403, "unexpected"],
    [400, "unexpected"],
    [429, "unexpected"],
  ] as const)("HTTP %i → %s", (status, outcome) => {
    expect(classifySignOutStatus(status)).toBe(outcome);
  });
});

describe("sign-out request", () => {
  it("posts to the existing Better Auth endpoint, same origin, uncached", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await requestSignOut(fetchImpl)).toBe("signedOut");
    expect(fetchImpl).toHaveBeenCalledWith("/api/auth/sign-out", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: "{}",
    });
  });

  it("maps a network failure to connection", async () => {
    expect(await requestSignOut(async () => {
      throw new TypeError("Failed to fetch");
    })).toBe("connection");
  });

  it("maps 503 to unconfirmed and 403 to unexpected", async () => {
    expect(await requestSignOut(async () => new Response("{}", { status: 503 }))).toBe("unconfirmed");
    expect(await requestSignOut(async () => new Response("{}", { status: 403 }))).toBe("unexpected");
  });
});

describe("one sign-out at a time", () => {
  it("shares the request in flight between double and parallel clicks", async () => {
    let resolve!: (outcome: SignOutOutcome) => void;
    const run = vi.fn(() => new Promise<SignOutOutcome>((r) => (resolve = r)));
    const signOut = createSignOutAction(run);
    const calls = [signOut(), signOut(), signOut()];
    expect(run).toHaveBeenCalledTimes(1);
    resolve("signedOut");
    expect(await Promise.all(calls)).toEqual(["signedOut", "signedOut", "signedOut"]);
  });

  it("sends a new request on retry after a failure", async () => {
    const outcomes: SignOutOutcome[] = ["connection", "unconfirmed", "signedOut"];
    const run = vi.fn(async () => outcomes.shift()!);
    const signOut = createSignOutAction(run);
    expect(await signOut()).toBe("connection");
    expect(await signOut()).toBe("unconfirmed");
    expect(await signOut()).toBe("signedOut");
    expect(run).toHaveBeenCalledTimes(3);
  });
});

describe("destination after sign-out", () => {
  it("keeps same-origin paths and refuses everything else", () => {
    expect(signOutDestination("/s/demo/de/account")).toBe("/s/demo/de/account");
    expect(signOutDestination("/de/account")).toBe("/de/account");
    for (const path of ["//evil.example", "https://evil.example", "javascript:alert(1)", "/\\evil.example", ""]) {
      expect(signOutDestination(path), path).toBe("/");
    }
  });
});

class FakeChannel {
  static instances: FakeChannel[] = [];
  posted: unknown[] = [];
  closed = false;
  onmessage: ((event: MessageEvent) => void) | null = null;
  constructor(public name: string) {
    FakeChannel.instances.push(this);
  }
  postMessage(message: unknown) {
    this.posted.push(message);
  }
  close() {
    this.closed = true;
  }
}

function fakeStorage() {
  const log: [string, string, string | null][] = [];
  return {
    log,
    storage: {
      setItem: (key: string, value: string) => log.push(["set", key, value]),
      removeItem: (key: string) => log.push(["remove", key, null]),
    } as unknown as Storage,
  };
}

describe("telling other tabs", () => {
  it("posts only the event type and time on the channel and through storage", () => {
    expect(hasSignedOutHere()).toBe(false);
    FakeChannel.instances = [];
    const { log, storage } = fakeStorage();
    notifySignedOut({ BroadcastChannel: FakeChannel as unknown as typeof BroadcastChannel, localStorage: storage }, 1234);
    const [channel] = FakeChannel.instances;
    expect(channel.name).toBe(AUTH_CHANNEL);
    expect(channel.posted).toEqual([{ type: "signed-out", at: 1234 }]);
    expect(channel.closed).toBe(true);
    expect(log).toEqual([
      ["set", AUTH_STORAGE_KEY, JSON.stringify({ type: "signed-out", at: 1234 })],
      ["remove", AUTH_STORAGE_KEY, null],
    ]);
    expect(hasSignedOutHere()).toBe(true); // this tab's own listener ignores the echo
  });

  it("falls back to storage when BroadcastChannel is missing", () => {
    const { log, storage } = fakeStorage();
    notifySignedOut({ localStorage: storage }, 1);
    expect(log[0][0]).toBe("set");
  });

  it("never throws when neither BroadcastChannel nor storage is available", () => {
    const blocked = {
      get localStorage(): Storage {
        throw new DOMException("The operation is insecure.", "SecurityError");
      },
      BroadcastChannel: class {
        constructor() {
          throw new Error("unsupported");
        }
      } as unknown as typeof BroadcastChannel,
    };
    expect(() => notifySignedOut(blocked)).not.toThrow();
    expect(() => notifySignedOut({})).not.toThrow();
  });
});

describe("listening in other tabs", () => {
  function storageEnv() {
    const listeners = new Set<(event: StorageEvent) => void>();
    return {
      listeners,
      env: {
        addEventListener: ((type: string, listener: (event: StorageEvent) => void) => {
          if (type === "storage") listeners.add(listener);
        }) as Window["addEventListener"],
        removeEventListener: ((type: string, listener: (event: StorageEvent) => void) => {
          if (type === "storage") listeners.delete(listener);
        }) as Window["removeEventListener"],
      },
      fire: (key: string | null, newValue: string | null) => {
        for (const listener of listeners) listener({ key, newValue } as StorageEvent);
      },
    };
  }

  it("reacts to the channel message and ignores other messages", () => {
    FakeChannel.instances = [];
    const onSignedOut = vi.fn();
    const stop = subscribeSignedOut(onSignedOut, { BroadcastChannel: FakeChannel as unknown as typeof BroadcastChannel });
    const [channel] = FakeChannel.instances;
    channel.onmessage!({ data: { type: "other" } } as MessageEvent);
    channel.onmessage!({ data: "signed-out" } as MessageEvent);
    channel.onmessage!({ data: { type: "signed-out" } } as MessageEvent);
    channel.onmessage!({ data: { type: "signed-out", at: "1" } } as MessageEvent);
    channel.onmessage!({ data: { type: "signed-out", at: Number.NaN } } as MessageEvent);
    expect(onSignedOut).not.toHaveBeenCalled();
    channel.onmessage!({ data: { type: "signed-out", at: 1 } } as MessageEvent);
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(onSignedOut).toHaveBeenCalledWith(1);
    stop();
    expect(channel.closed).toBe(true);
  });

  it("reacts to the storage fallback and ignores removals, other keys and junk", () => {
    const s = storageEnv();
    const onSignedOut = vi.fn();
    const stop = subscribeSignedOut(onSignedOut, s.env);
    s.fire("other", JSON.stringify({ type: "signed-out" }));
    s.fire(AUTH_STORAGE_KEY, null);
    s.fire(AUTH_STORAGE_KEY, "not json");
    expect(onSignedOut).not.toHaveBeenCalled();
    s.fire(AUTH_STORAGE_KEY, JSON.stringify({ type: "signed-out" }));
    expect(onSignedOut).not.toHaveBeenCalled();
    s.fire(AUTH_STORAGE_KEY, JSON.stringify({ type: "signed-out", at: 2 }));
    expect(onSignedOut).toHaveBeenCalledTimes(1);
    expect(onSignedOut).toHaveBeenCalledWith(2);
    stop();
    expect(s.listeners.size).toBe(0);
  });

  it("never throws without BroadcastChannel and storage events", () => {
    expect(() => subscribeSignedOut(() => {}, {})()).not.toThrow();
  });
});
