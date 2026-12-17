import "server-only";

import { getCustomerAccess } from "@/lib/customer-authorization";

export type AccountPanelState =
  | "GUEST"
  | "AUTHORIZED"
  | "EMAIL_NOT_VERIFIED"
  | "LOAD_FAILED";

/**
 * Resolve the mobile account presentation state
 * from the existing server-side customer access policy.
 * Never expose customer identity or session data.
 */
export async function getAccountPanelState(): Promise<AccountPanelState> {
  try {
    const access = await getCustomerAccess();

    if (access.allowed) {
      return "AUTHORIZED";
    }

    if (access.reason === "EMAIL_NOT_VERIFIED") {
      return "EMAIL_NOT_VERIFIED";
    }

    return "GUEST";
  } catch {
    console.error("[account-panel] Unable to resolve customer access");
    return "LOAD_FAILED";
  }
}
