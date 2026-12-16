import { describe, expect, it } from "vitest";
import { resolveCustomerAccess } from "./customer-access-policy";

const verified = {
  id: "customer-1",
  email: "customer@example.com",
  emailVerified: true,
};

describe("Customer access policy", () => {
  it("rejects anonymous visitors", () => {
    expect(resolveCustomerAccess(null)).toEqual({
      allowed: false,
      reason: "UNAUTHORIZED",
    });
  });

  it("rejects unverified email addresses", () => {
    expect(
      resolveCustomerAccess({
        ...verified,
        emailVerified: false,
      }),
    ).toEqual({
      allowed: false,
      reason: "EMAIL_NOT_VERIFIED",
    });
  });

  it.each(["", " ", "   "])(
    "rejects empty user identity %j",
    (id) => {
      expect(
        resolveCustomerAccess({
          ...verified,
          id,
        }),
      ).toEqual({
        allowed: false,
        reason: "UNAUTHORIZED",
      });
    },
  );

  it.each(["", " ", "   "])(
    "rejects empty session email %j",
    (email) => {
      expect(
        resolveCustomerAccess({
          ...verified,
          email,
        }),
      ).toEqual({
        allowed: false,
        reason: "UNAUTHORIZED",
      });
    },
  );

  it("allows a verified authenticated customer", () => {
    expect(resolveCustomerAccess(verified)).toEqual({
      allowed: true,
      userId: verified.id,
      email: verified.email,
    });
  });

  it("preserves the exact authenticated owner identity", () => {
    const other = {
      ...verified,
      id: "customer-2",
    };

    expect(resolveCustomerAccess(other)).toEqual({
      allowed: true,
      userId: "customer-2",
      email: verified.email,
    });
  });

  it("does not grant administrative permissions", () => {
    const access = resolveCustomerAccess(verified);

    expect(access).not.toHaveProperty("role");
    expect(access).not.toHaveProperty("permissions");
    expect(access).not.toHaveProperty("membership");
  });
});
