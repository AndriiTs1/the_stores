import "server-only";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  hasStorePermission,
  type StorePermission,
} from "./store-role-policy";

export async function getCurrentUser() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  return session?.user ?? null;
}

export async function requireUser() {
  const user = await getCurrentUser();

  if (!user) {
    throw new Error("UNAUTHORIZED");
  }

  return user;
}

export async function requirePlatformRole(
  allowedRoles: readonly ("OWNER" | "ADMIN")[] = ["OWNER", "ADMIN"],
) {
  const user = await requireUser();

  const membership = await db.platformMembership.findUnique({
    where: { userId: user.id },
  });

  if (!membership || !allowedRoles.includes(membership.role)) {
    throw new Error("FORBIDDEN");
  }

  return { user, membership };
}

export async function requireStoreRole(
  storeId: string,
  allowedRoles: readonly ("OWNER" | "MANAGER" | "STAFF")[] = [
    "OWNER",
    "MANAGER",
    "STAFF",
  ],
) {
  const user = await requireUser();

  const membership = await db.storeMembership.findUnique({
    where: {
      userId_storeId: {
        userId: user.id,
        storeId,
      },
    },
  });

  if (!membership || !allowedRoles.includes(membership.role)) {
    throw new Error("FORBIDDEN");
  }

  return { user, membership };
}

export async function requireSellerRole(
  storeId: string,
  sellerId: string,
  allowedRoles: readonly ("OWNER" | "MANAGER" | "STAFF")[] = [
    "OWNER",
    "MANAGER",
    "STAFF",
  ],
) {
  const user = await requireUser();

  const membership = await db.sellerMembership.findFirst({
    where: {
      userId: user.id,
      storeId,
      sellerId,
    },
  });

  if (!membership || !allowedRoles.includes(membership.role)) {
    throw new Error("FORBIDDEN");
  }

  return { user, membership };
}


/**
 * Authorize one explicit store operation using the authenticated server identity.
 * Membership is always scoped to both user and store.
 */
export async function requireStorePermission(
  storeId: string,
  permission: StorePermission,
) {
  const user = await requireUser();

  const membership = await db.storeMembership.findUnique({
    where: {
      userId_storeId: {
        userId: user.id,
        storeId,
      },
    },
  });

  if (
    !membership ||
    !hasStorePermission(membership.role, permission)
  ) {
    throw new Error("FORBIDDEN");
  }

  return { user, membership };
}


/**
 * Resolve administrative access for a specific store.
 * Platform privileges and store membership are checked
 * independently using the authenticated server identity.
 */
export async function getStoreAdminAccess(storeId: string) {
  const user = await getCurrentUser();

  if (!user) {
    return { allowed: false, reason: "UNAUTHORIZED" } as const;
  }

  const [platform, membership] = await Promise.all([
    db.platformMembership.findUnique({
      where: { userId: user.id },
    }),
    db.storeMembership.findUnique({
      where: {
        userId_storeId: {
          userId: user.id,
          storeId,
        },
      },
    }),
  ]);

  const platformAllowed =
    platform?.role === "OWNER" ||
    platform?.role === "ADMIN";

  if (platformAllowed) {
    return {
      allowed: true,
      user,
      scope: "PLATFORM",
      role: "OWNER",
    } as const;
  }

  if (
    !membership ||
    !["OWNER", "MANAGER", "STAFF"].includes(membership.role)
  ) {
    return { allowed: false, reason: "FORBIDDEN" } as const;
  }

  return {
    allowed: true,
    user,
    scope: "STORE",
    role: membership.role,
  } as const;
}
