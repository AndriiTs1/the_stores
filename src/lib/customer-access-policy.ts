/**
 * Customer account access is independent of staff roles.
 * Identity must originate from a trusted server session.
 */

export type CustomerIdentity = {
  id: string;
  email: string;
  emailVerified: boolean;
};

export type CustomerAccessDecision =
  | {
      allowed: true;
      userId: string;
      email: string;
    }
  | {
      allowed: false;
      reason: "UNAUTHORIZED" | "EMAIL_NOT_VERIFIED";
    };

export function resolveCustomerAccess(
  user: CustomerIdentity | null,
): CustomerAccessDecision {
  if (!user || !user.id.trim() || !user.email.trim()) {
    return {
      allowed: false,
      reason: "UNAUTHORIZED",
    };
  }

  if (user.emailVerified !== true) {
    return {
      allowed: false,
      reason: "EMAIL_NOT_VERIFIED",
    };
  }

  return {
    allowed: true,
    userId: user.id,
    email: user.email,
  };
}
