import "server-only";

import { getCurrentUser } from "@/lib/authorization";
import { resolveCustomerAccess } from "@/lib/customer-access-policy";

/**
 * Resolve customer identity exclusively from the server session.
 * Never accept ownership identifiers from browser input.
 */
export async function getCustomerAccess() {
  const user = await getCurrentUser();

  return resolveCustomerAccess(user);
}

export async function requireCustomerAccess() {
  const access = await getCustomerAccess();

  if (!access.allowed) {
    throw new Error(access.reason);
  }

  return access;
}
