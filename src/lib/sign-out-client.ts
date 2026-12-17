/**
 * Browser side of the customer sign-out (Stage 3.8): one request to Better Auth's POST /api/auth/sign-out, whose
 * before hook (auth-sign-out-hook.ts) answers 200 only once the session is confirmed gone, 503 when that is not
 * confirmed. Other tabs learn about it through a message that carries no token, email or id.
 */

export type SignOutOutcome =
  | "signedOut"
  | "unconfirmed"
  | "serviceUnavailable"
  | "unexpected"
  | "connection";

export type SignOutError = Exclude<SignOutOutcome, "signedOut">;

export function classifySignOutStatus(status: number): SignOutOutcome {
  if (status >= 200 && status < 300) return "signedOut";
  if (status === 503) return "unconfirmed";
  if (status >= 500) return "serviceUnavailable";
  return "unexpected"; // 403 Origin refusal, 4xx: nothing a retry in this page would fix
}

export async function requestSignOut(fetchImpl: typeof fetch = fetch): Promise<SignOutOutcome> {
  try {
    const response = await fetchImpl("/api/auth/sign-out", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: "{}",
    });
    return classifySignOutStatus(response.status);
  } catch {
    return "connection";
  }
}

/** One sign-out at a time: calls while a request is in flight share it; a later call (a retry) sends a new one. */
export function createSignOutAction(run: () => Promise<SignOutOutcome> = requestSignOut) {
  let inFlight: Promise<SignOutOutcome> | null = null;
  return () => {
    inFlight ??= run().finally(() => {
      inFlight = null;
    });
    return inFlight;
  };
}

/** Where to go after signing out: a same-origin path only. */
export function signOutDestination(path: string): string {
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : "/";
}

export const AUTH_CHANNEL = "the-stores-auth";
export const AUTH_STORAGE_KEY = "the-stores-auth-event";

type SignedOutMessage = { type: "signed-out"; at: number };

type BrowserEnv = {
  BroadcastChannel?: typeof BroadcastChannel;
  localStorage?: Storage;
  addEventListener?: Window["addEventListener"];
  removeEventListener?: Window["removeEventListener"];
};

const browser = () => globalThis as unknown as BrowserEnv;

let signedOutHere = false;

/** True once this tab announced its own sign-out: its listener ignores the echo while the page is replaced. */
export function hasSignedOutHere(): boolean {
  return signedOutHere;
}

/** Tells other tabs; never throws, so a missing channel or blocked storage cannot stop the sign-out. */
export function notifySignedOut(env: BrowserEnv = browser(), now = Date.now()): void {
  signedOutHere = true;
  const message: SignedOutMessage = { type: "signed-out", at: now };
  try {
    const channel = new env.BroadcastChannel!(AUTH_CHANNEL);
    channel.postMessage(message);
    channel.close();
  } catch {
    // Fallback below.
  }
  try {
    const storage = env.localStorage!;
    storage.setItem(AUTH_STORAGE_KEY, JSON.stringify(message));
    storage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // No way to reach other tabs; they show the guest state on their next request.
  }
}

/** The time of a sign-out message, or null for anything else. */
const signedOutAt = (value: unknown): number | null => {
  if (typeof value !== "object" || value === null) return null;
  const { type, at } = value as { type?: unknown; at?: unknown };
  return type === "signed-out" && typeof at === "number" && Number.isFinite(at) ? at : null;
};

/**
 * Calls `onSignedOut(at)` when another tab signs out, `at` being when it did (Date.now() there). Returns the
 * unsubscribe function. Never throws.
 */
export function subscribeSignedOut(onSignedOut: (at: number) => void, env: BrowserEnv = browser()): () => void {
  const cleanups: (() => void)[] = [];
  try {
    const channel = new env.BroadcastChannel!(AUTH_CHANNEL);
    channel.onmessage = (event: MessageEvent) => {
      const at = signedOutAt(event.data);
      if (at !== null) onSignedOut(at);
    };
    cleanups.push(() => channel.close());
  } catch {
    // Storage events below.
  }
  try {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_STORAGE_KEY || !event.newValue) return;
      let at: number | null = null;
      try {
        at = signedOutAt(JSON.parse(event.newValue));
      } catch {
        // Not ours.
      }
      if (at !== null) onSignedOut(at);
    };
    env.addEventListener!("storage", onStorage);
    cleanups.push(() => env.removeEventListener?.("storage", onStorage));
  } catch {
    // No storage events either.
  }
  return () => {
    for (const cleanup of cleanups) cleanup();
  };
}
