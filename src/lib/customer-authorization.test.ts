import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/authorization", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

import {
  getCustomerAccess,
  requireCustomerAccess,
} from "./customer-authorization";

const verified = {
  id: "user-1",
  email: "customer@example.com",
  emailVerified: true,
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("Customer server authorization", () => {
  it("rejects anonymous sessions", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);

    await expect(getCustomerAccess()).resolves.toEqual({
      allowed: false,
      reason: "UNAUTHORIZED",
    });
  });

  it("blocks anonymous protected operations", async () => {
    mocks.getCurrentUser.mockResolvedValue(null);

    await expect(requireCustomerAccess())
      .rejects.toThrow("UNAUTHORIZED");
  });

  it("blocks unverified accounts", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      ...verified,
      emailVerified: false,
    });

    await expect(requireCustomerAccess())
      .rejects.toThrow("EMAIL_NOT_VERIFIED");
  });

  it("uses authenticated server identity", async () => {
    mocks.getCurrentUser.mockResolvedValue(verified);

    await expect(requireCustomerAccess()).resolves.toEqual({
      allowed: true,
      userId: verified.id,
      email: verified.email,
    });

    expect(mocks.getCurrentUser)
      .toHaveBeenCalledExactlyOnceWith();
  });

  it("does not reuse identity between requests", async () => {
    mocks.getCurrentUser
      .mockResolvedValueOnce(verified)
      .mockResolvedValueOnce({
        ...verified,
        id: "user-2",
        email: "other@example.com",
      });

    const first = await requireCustomerAccess();
    const second = await requireCustomerAccess();

    expect(first.userId).toBe("user-1");
    expect(second.userId).toBe("user-2");
    expect(second.email).toBe("other@example.com");
  });

  it("fails closed when session resolution fails", async () => {
    mocks.getCurrentUser.mockRejectedValue(
      new Error("SESSION_UNAVAILABLE"),
    );

    await expect(requireCustomerAccess())
      .rejects.toThrow("SESSION_UNAVAILABLE");
  });

  it("does not propagate administrative privileges", async () => {
    mocks.getCurrentUser.mockResolvedValue({
      ...verified,
      role: "OWNER",
      permissions: ["admin"],
    });

    await expect(requireCustomerAccess()).resolves.toEqual({
      allowed: true,
      userId: verified.id,
      email: verified.email,
    });
  });

  it("rejects a session that is no longer available", async () => {
    mocks.getCurrentUser
      .mockResolvedValueOnce(verified)
      .mockResolvedValueOnce(null);

    await expect(requireCustomerAccess()).resolves.toMatchObject({
      userId: verified.id,
    });

    await expect(requireCustomerAccess())
      .rejects.toThrow("UNAUTHORIZED");
  });
});
