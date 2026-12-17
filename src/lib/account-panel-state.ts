import "server-only";

import { headers } from "next/headers";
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
const getAccountSession = cache(
  async (): Promise<{ state: AccountPanelState; sessionId: string | null }> => {
    try {
      const session = await auth.api.getSession({
        headers: await headers(),
      });
      const access = resolveCustomerAccess(session?.user ?? null);

      if (access.allowed) {
        return { state: "AUTHORIZED", sessionId: session!.session.id };
      }

      if (access.reason === "EMAIL_NOT_VERIFIED") {
        return { state: "EMAIL_NOT_VERIFIED", sessionId: session!.session.id };
      }

      return { state: "GUEST", sessionId: null };
    } catch {
      console.error("[account-panel] Unable to resolve customer access");
      return { state: "LOAD_FAILED", sessionId: null };
    }
  },
);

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

/** Whether a page's binding belongs to the session of this request. False without a session or on any doubt. */
export async function viewBelongsToSession(binding: unknown): Promise<boolean> {
  const { sessionId } = await getAccountSession();
  if (!sessionId) return false;
  try {
    return matchesViewBinding(await authSecret(), sessionId, binding);
  } catch {
    return false;
  }
}
