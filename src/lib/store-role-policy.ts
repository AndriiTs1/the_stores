export type StoreRole = "OWNER" | "MANAGER" | "STAFF";

export type StorePermission =
  | "products.read"
  | "products.update"
  | "products.managePrices"
  | "inventory.read"
  | "inventory.adjust"
  | "orders.read"
  | "orders.process"
  | "orders.cancel"
  | "settings.manage"
  | "staff.manage";

const ROLE_PERMISSIONS: Record<
  StoreRole,
  readonly StorePermission[]
> = {
  OWNER: [
    "products.read",
    "products.update",
    "products.managePrices",
    "inventory.read",
    "inventory.adjust",
    "orders.read",
    "orders.process",
    "orders.cancel",
    "settings.manage",
    "staff.manage",
  ],

  MANAGER: [
    "products.read",
    "inventory.read",
    "orders.read",
    "orders.process",
  ],

  STAFF: [
    "products.read",
    "inventory.read",
    "orders.read",
  ],
};

export function hasStorePermission(
  role: StoreRole,
  permission: StorePermission,
): boolean {
  if (!Object.hasOwn(ROLE_PERMISSIONS, role)) {
    return false;
  }

  return ROLE_PERMISSIONS[role].includes(permission);
}


export type AdminOrderTransition = "CANCELLED" | "FULFILLED";

/**
 * Return only operational transitions permitted by both
 * the current order status and the effective store role.
 */
export function getAllowedOrderTransitions(
  role: StoreRole,
  currentStatus: string,
): AdminOrderTransition[] {
  if (
    currentStatus === "PENDING" &&
    hasStorePermission(role, "orders.cancel")
  ) {
    return ["CANCELLED"];
  }

  if (
    currentStatus === "PAID" &&
    hasStorePermission(role, "orders.process")
  ) {
    return ["FULFILLED"];
  }

  return [];
}
