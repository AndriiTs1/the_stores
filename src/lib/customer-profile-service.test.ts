import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  requireCustomerForView: vi.fn(),
  transaction: vi.fn(),
  queryRaw: vi.fn(),
  profileUpsert: vi.fn(),
  addressFindFirst: vi.fn(),
  addressCreate: vi.fn(),
  addressUpdate: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/account-panel-state", () => ({
  requireCustomerForView: mocks.requireCustomerForView,
}));

vi.mock("@/lib/db", () => ({
  db: {
    $transaction: mocks.transaction,
  },
}));

import { saveCustomerProfile } from "./customer-profile-service";

const identity = {
  userId: "user-1",
  email: "customer@example.com",
};

const BINDING = "page-binding";

const values = {
  firstName: "Test",
  lastName: "Customer",
  salutation: "",
  email: "customer@example.com",
  phone: "",
  country: "CH",
  city: "Lugano",
  zip: "6900",
  street: "Via Test 10",
  addressDetails: "",
};

const tx = {
  $queryRaw: mocks.queryRaw,
  customerProfile: {
    upsert: mocks.profileUpsert,
  },
  customerAddress: {
    findFirst: mocks.addressFindFirst,
    create: mocks.addressCreate,
    update: mocks.addressUpdate,
  },
};

beforeEach(() => {
  vi.resetAllMocks();

  mocks.requireCustomerForView.mockResolvedValue(identity);

  mocks.transaction.mockImplementation(
    async (callback) => callback(tx),
  );

  mocks.queryRaw.mockResolvedValue([]);
  mocks.profileUpsert.mockResolvedValue({
    id: "profile-1",
  });

  mocks.addressFindFirst.mockResolvedValue(null);
  mocks.addressCreate.mockResolvedValue({
    id: "address-1",
  });
  mocks.addressUpdate.mockResolvedValue({
    id: "address-1",
  });
});

describe("Customer profile persistence", () => {
  it("passes the page binding to the session check and writes for the identity it returns", async () => {
    await saveCustomerProfile(values, BINDING);

    expect(mocks.requireCustomerForView)
      .toHaveBeenCalledExactlyOnceWith(BINDING);
    expect(mocks.profileUpsert.mock.calls[0][0].where)
      .toEqual({ userId: "user-1" });
  });

  it.each([
    "VIEW_SESSION_MISMATCH",
    "SESSION_UNAVAILABLE",
  ])("rejects %s before database access", async (code) => {
    mocks.requireCustomerForView.mockRejectedValue(new Error(code));

    await expect(saveCustomerProfile(values, "stale-binding"))
      .rejects.toThrow(code);

    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.profileUpsert).not.toHaveBeenCalled();
  });

  it("checks the session before parsing: an invalid payload with a stale binding never writes", async () => {
    mocks.requireCustomerForView.mockRejectedValue(new Error("VIEW_SESSION_MISMATCH"));

    await expect(saveCustomerProfile({ junk: true }, undefined))
      .rejects.toThrow("VIEW_SESSION_MISMATCH");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects anonymous requests before database access", async () => {
    mocks.requireCustomerForView.mockRejectedValue(
      new Error("UNAUTHORIZED"),
    );

    await expect(saveCustomerProfile(values, BINDING))
      .rejects.toThrow("UNAUTHORIZED");

    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects unverified accounts before database access", async () => {
    mocks.requireCustomerForView.mockRejectedValue(
      new Error("EMAIL_NOT_VERIFIED"),
    );

    await expect(saveCustomerProfile(values, BINDING))
      .rejects.toThrow("EMAIL_NOT_VERIFIED");

    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects invalid profile data", async () => {
    await expect(saveCustomerProfile({
      ...values,
      firstName: "",
    }, BINDING)).resolves.toEqual({
      ok: false,
      code: "VALIDATION_ERROR",
    });

    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects email changes", async () => {
    await expect(saveCustomerProfile({
      ...values,
      email: "other@example.com",
    }, BINDING)).resolves.toEqual({
      ok: false,
      code: "EMAIL_CHANGE_NOT_ALLOWED",
    });

    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("creates a profile for the authenticated user", async () => {
    await expect(saveCustomerProfile(values, BINDING))
      .resolves.toEqual({ ok: true });

    expect(mocks.profileUpsert).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
      },
      create: {
        userId: "user-1",
        firstName: "Test",
        lastName: "Customer",
        salutation: null,
        phone: null,
      },
      update: {
        firstName: "Test",
        lastName: "Customer",
        salutation: null,
        phone: null,
      },
      select: {
        id: true,
      },
    });
  });

  it("ignores browser-supplied ownership identifiers", async () => {
    await expect(saveCustomerProfile({
      ...values,
      userId: "attacker-target",
      profileId: "foreign-profile",
      id: "foreign-address",
    }, BINDING)).resolves.toEqual({ ok: true });

    expect(mocks.profileUpsert.mock.calls[0][0].where)
      .toEqual({ userId: "user-1" });

    expect(mocks.addressCreate.mock.calls[0][0].data.profileId)
      .toBe("profile-1");
  });

  it("creates a default address when none exists", async () => {
    await saveCustomerProfile(values, BINDING);

    expect(mocks.addressCreate).toHaveBeenCalledWith({
      data: {
        profileId: "profile-1",
        country: "CH",
        city: "Lugano",
        zip: "6900",
        street: "Via Test 10",
        addressDetails: null,
        isDefault: true,
      },
    });

    expect(mocks.addressUpdate).not.toHaveBeenCalled();
  });

  it("updates an existing default address without duplication", async () => {
    mocks.addressFindFirst.mockResolvedValue({
      id: "address-existing",
    });

    await saveCustomerProfile(values, BINDING);

    expect(mocks.addressUpdate).toHaveBeenCalledWith({
      where: {
        id: "address-existing",
        profileId: "profile-1",
      },
      data: {
        country: "CH",
        city: "Lugano",
        zip: "6900",
        street: "Via Test 10",
        addressDetails: null,
      },
    });

    expect(mocks.addressCreate).not.toHaveBeenCalled();
  });

  it("only searches for the current profile default address", async () => {
    await saveCustomerProfile(values, BINDING);

    expect(mocks.addressFindFirst).toHaveBeenCalledWith({
      where: {
        profileId: "profile-1",
        isDefault: true,
      },
      select: {
        id: true,
      },
    });
  });

  it("uses a single transaction for persistence", async () => {
    await saveCustomerProfile(values, BINDING);

    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.profileUpsert).toHaveBeenCalledTimes(1);
    expect(mocks.addressCreate).toHaveBeenCalledTimes(1);
  });

  it("requests a parameterized owner lock before writes", async () => {
    await saveCustomerProfile(values, BINDING);

    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);

    expect(mocks.queryRaw.mock.calls[0][1])
      .toBe("customer-profile:v1:user-1");

    expect(mocks.queryRaw.mock.invocationCallOrder[0])
      .toBeLessThan(
        mocks.profileUpsert.mock.invocationCallOrder[0],
      );
  });

  it("does not write when the owner lock fails", async () => {
    mocks.queryRaw.mockRejectedValue(
      new Error("LOCK_FAILED"),
    );

    await expect(saveCustomerProfile(values, BINDING))
      .rejects.toThrow("LOCK_FAILED");

    expect(mocks.profileUpsert).not.toHaveBeenCalled();
    expect(mocks.addressCreate).not.toHaveBeenCalled();
    expect(mocks.addressUpdate).not.toHaveBeenCalled();
  });

  it("does not report success when address persistence fails", async () => {
    mocks.addressCreate.mockRejectedValue(
      new Error("ADDRESS_WRITE_FAILED"),
    );

    await expect(saveCustomerProfile(values, BINDING))
      .rejects.toThrow("ADDRESS_WRITE_FAILED");
  });

  it("supports international profile addresses", async () => {
    await expect(saveCustomerProfile({
      ...values,
      country: "IT",
      city: "Como",
      zip: "22100",
    }, BINDING)).resolves.toEqual({ ok: true });

    expect(mocks.addressCreate.mock.calls[0][0].data)
      .toMatchObject({
        country: "IT",
        city: "Como",
        zip: "22100",
      });
  });
});
