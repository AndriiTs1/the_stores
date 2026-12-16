import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/customer-authorization", () => ({
  getCustomerAccess: mocks.access,
}));

vi.mock("@/lib/db", () => ({
  db: {
    customerProfile: {
      findUnique: mocks.findUnique,
    },
  },
}));

import { getCustomerProfile } from "./customer-profile-read-service";

const identity = {
  allowed: true,
  userId: "user-1",
  email: "customer@example.com",
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.access.mockResolvedValue(identity);
  mocks.findUnique.mockResolvedValue(null);
});

describe("Customer profile read service", () => {
  it.each(["UNAUTHORIZED", "EMAIL_NOT_VERIFIED"])(
    "rejects %s without querying the database",
    async (reason) => {
      mocks.access.mockResolvedValue({
        allowed: false,
        reason,
      });

      await expect(getCustomerProfile()).resolves.toEqual({
        ok: false,
        code: reason,
      });

      expect(mocks.findUnique).not.toHaveBeenCalled();
    },
  );

  it("returns empty defaults for a new customer", async () => {
    await expect(getCustomerProfile()).resolves.toEqual({
      ok: true,
      hasProfile: false,
      values: {
        firstName: "",
        lastName: "",
        salutation: "",
        email: identity.email,
        phone: "",
        country: "CH",
        city: "",
        zip: "",
        street: "",
        addressDetails: "",
      },
    });
  });

  it("queries only the authenticated owner", async () => {
    await getCustomerProfile();

    expect(mocks.findUnique).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        where: { userId: identity.userId },
      }),
    );
  });

  it("selects only the default address", async () => {
    await getCustomerProfile();

    expect(mocks.findUnique.mock.calls[0][0].select.addresses)
      .toMatchObject({
        where: { isDefault: true },
        take: 1,
      });
  });

  it("restores saved personal and address data", async () => {
    mocks.findUnique.mockResolvedValue({
      firstName: "Test",
      lastName: "Customer",
      salutation: "mr",
      phone: null,
      addresses: [{
        country: "IT",
        city: "Como",
        zip: "22100",
        street: "Via Test 10",
        addressDetails: null,
      }],
    });

    await expect(getCustomerProfile()).resolves.toEqual({
      ok: true,
      hasProfile: true,
      values: {
        firstName: "Test",
        lastName: "Customer",
        salutation: "mr",
        email: identity.email,
        phone: "",
        country: "IT",
        city: "Como",
        zip: "22100",
        street: "Via Test 10",
        addressDetails: "",
      },
    });
  });

  it("handles a profile without an address", async () => {
    mocks.findUnique.mockResolvedValue({
      firstName: "Test",
      lastName: "Customer",
      salutation: null,
      phone: null,
      addresses: [],
    });

    await expect(getCustomerProfile()).resolves.toMatchObject({
      ok: true,
      hasProfile: true,
      values: {
        firstName: "Test",
        country: "CH",
        street: "",
        zip: "",
      },
    });
  });

  it("does not return fake data after a database failure", async () => {
    mocks.findUnique.mockRejectedValue(
      new Error("DATABASE_UNAVAILABLE"),
    );

    await expect(getCustomerProfile())
      .rejects.toThrow("DATABASE_UNAVAILABLE");
  });
});
