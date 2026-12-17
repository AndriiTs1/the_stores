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

/** Tells other tabs; never throws, so a missing channel or blocked storage cannot stop the sign-out. */
export function notifySignedOut(env: BrowserEnv = browser(), now = Date.now()): void {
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

const isSignedOut = (value: unknown): boolean =>
  typeof value === "object" && value !== null && (value as { type?: unknown }).type === "signed-out";

/** Calls `onSignedOut` when another tab signs out. Returns the unsubscribe function. Never throws. */
export function subscribeSignedOut(onSignedOut: () => void, env: BrowserEnv = browser()): () => void {
  const cleanups: (() => void)[] = [];
  try {
    const channel = new env.BroadcastChannel!(AUTH_CHANNEL);
    channel.onmessage = (event: MessageEvent) => {
      if (isSignedOut(event.data)) onSignedOut();
    };
    cleanups.push(() => channel.close());
  } catch {
    // Storage events below.
  }
  try {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== AUTH_STORAGE_KEY || !event.newValue) return;
      try {
        if (isSignedOut(JSON.parse(event.newValue))) onSignedOut();
      } catch {
        // Not ours.
      }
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
