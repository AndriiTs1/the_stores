import "server-only";

import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { resolveCustomerAccess } from "@/lib/customer-access-policy";
import { createViewBinding, matchesViewBinding } from "@/lib/account-view-binding";

export type AccountPanelState =
  | "GUEST"
  | "AUTHORIZED"
  | "EMAIL_NOT_VERIFIED"
  | "LOAD_FAILED";

/**
 * The request's session as the account UI needs it, from the same server session and access policy as
 * getCustomerAccess (customer-authorization.ts). The session id never leaves the server.
 */
type AccountSession = {
  state: AccountPanelState;
  sessionId: string | null;
  /** Set only when AUTHORIZED: the identity a profile write uses. */
  customer: { userId: string; email: string } | null;
};

/**
 * One read of the request's session. `refresh: false` is the session check (/api/account/session): Better Auth's
 * disableRefresh, so a check never extends the session (no expiresAt/updatedAt update). An expired session is
 * still removed by Better Auth on any read.
 */
async function readAccountSession({ refresh }: { refresh: boolean }): Promise<AccountSession> {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
      ...(refresh ? {} : { query: { disableRefresh: true } }),
    });
    const access = resolveCustomerAccess(session?.user ?? null);

    if (access.allowed) {
      return {
        state: "AUTHORIZED",
        sessionId: session!.session.id,
        customer: { userId: access.userId, email: access.email },
      };
    }

    if (access.reason === "EMAIL_NOT_VERIFIED") {
      return { state: "EMAIL_NOT_VERIFIED", sessionId: session!.session.id, customer: null };
    }

    return { state: "GUEST", sessionId: null, customer: null };
  } catch (error) {
    // Next.js's own signals (e.g. "render this per request" during a build) are not failures: hand them back.
    unstable_rethrow(error);
    console.error("[account-panel] Unable to resolve customer access");
    return { state: "LOAD_FAILED", sessionId: null, customer: null };
  }
}

/** Page renders and writes: the session as the existing policy reads it (and refreshes it), once per request. */
const getAccountSession = cache(() => readAccountSession({ refresh: true }));

/**
 * Resolve the mobile account presentation state
 * from the existing server-side customer access policy.
 * Never expose customer identity or session data.
 * Once per request: the layout's tab guard and the account panel share it.
 */
export const getAccountPanelState = cache(
  async (): Promise<AccountPanelState> => (await getAccountSession()).state,
);

const authSecret = async () => (await auth.$context).secret;

/** The state plus an opaque binding of this render to its session (account-view-binding.ts), for the page guard. */
export const getAccountView = cache(
  async (): Promise<{ state: AccountPanelState; binding: string | null }> => {
    const { state, sessionId } = await getAccountSession();
    if (!sessionId) return { state, binding: null };
    try {
      return { state, binding: createViewBinding(await authSecret(), sessionId) };
    } catch {
      return { state, binding: null }; // never confirmable: the guard keeps personal data hidden
    }
  },
);

/**
 * The page guard's check (GET /api/account/session): the current state and whether a page's binding belongs to
 * this session. Its own read without a refresh, never the request's shared (refreshing) read: a check, also a
 * periodic one, cannot extend the session. False without a session or on any doubt.
 */
export async function checkAccountView(binding: unknown): Promise<{ state: AccountPanelState; match: boolean }> {
  const { state, sessionId } = await readAccountSession({ refresh: false });
  if (!sessionId) return { state, match: false };
  try {
    return { state, match: matchesViewBinding(await authSecret(), sessionId, binding) };
  } catch {
    return { state, match: false };
  }
}

/**
 * The customer a write from a rendered page may act for (Stage 3.8d.3a): from one session read, the identity
 * (same policy as requireCustomerAccess) and the check that the page's binding was made for this very session.
 * A form rendered for another session (another customer, an ended or a renewed session) cannot write.
 * Throws UNAUTHORIZED, EMAIL_NOT_VERIFIED, VIEW_SESSION_MISMATCH or SESSION_UNAVAILABLE.
 */
export async function requireCustomerForView(binding: unknown): Promise<{ userId: string; email: string }> {
  const { state, sessionId, customer } = await getAccountSession();
  if (state === "LOAD_FAILED") throw new Error("SESSION_UNAVAILABLE");
  if (state === "GUEST") throw new Error("UNAUTHORIZED");
  if (state === "EMAIL_NOT_VERIFIED" || !customer) throw new Error("EMAIL_NOT_VERIFIED");
  let matches = false;
  try {
    matches = matchesViewBinding(await authSecret(), sessionId, binding);
  } catch {
    matches = false;
  }
  if (!matches) throw new Error("VIEW_SESSION_MISMATCH");
  return customer;
}
