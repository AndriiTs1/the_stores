import { describe, expect, it } from "vitest";
import {
  hasStorePermission,
  getAllowedOrderTransitions,
  type StorePermission,
  type StoreRole,
} from "./store-role-policy";

const permissions: StorePermission[] = [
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
];

describe("Store role policy", () => {
  it("grants OWNER all store permissions", () => {
    for (const permission of permissions) {
      expect(
        hasStorePermission("OWNER", permission),
      ).toBe(true);
    }
  });

  it("keeps MANAGER within operational permissions", () => {
    const allowed: StorePermission[] = [
      "products.read",
      "inventory.read",
      "orders.read",
      "orders.process",
    ];

    for (const permission of permissions) {
      expect(
        hasStorePermission("MANAGER", permission),
      ).toBe(allowed.includes(permission));
    }
  });

  it("restricts STAFF to read-only permissions", () => {
    const allowed: StorePermission[] = [
      "products.read",
      "inventory.read",
      "orders.read",
    ];

    for (const permission of permissions) {
      expect(
        hasStorePermission("STAFF", permission),
      ).toBe(allowed.includes(permission));
    }
  });

  it("does not grant unknown roles permissions", () => {
    expect(
      hasStorePermission(
        "UNKNOWN" as StoreRole,
        "orders.read",
      ),
    ).toBe(false);
  });
});


describe("Allowed administrative order transitions", () => {
  const roles = ["OWNER", "MANAGER", "STAFF"] as const;

  const statuses = [
    "PENDING",
    "PAID",
    "FULFILLED",
    "CANCELLED",
    "REFUNDED",
    "UNKNOWN",
  ] as const;

  for (const role of roles) {
    for (const status of statuses) {
      it(`${role}: ${status}`, () => {
        const expected =
          role === "OWNER" && status === "PENDING"
            ? ["CANCELLED"]
            : role !== "STAFF" && status === "PAID"
              ? ["FULFILLED"]
              : [];

        expect(
          getAllowedOrderTransitions(role, status),
        ).toEqual(expected);
      });
    }
  }

  it("rejects transitions for unknown roles", () => {
    expect(
      getAllowedOrderTransitions(
        "UNKNOWN" as StoreRole,
        "PAID",
      ),
    ).toEqual([]);
  });
});
