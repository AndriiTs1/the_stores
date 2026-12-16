import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
}));

vi.mock("@/lib/customer-profile-service", () => ({
  saveCustomerProfile: mocks.save,
}));

import {
  saveCustomerProfileAction,
} from "../app/s/[site]/[locale]/account/actions";

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Customer profile server action", () => {
  it("returns success only after persistence succeeds", async () => {
    const input = { firstName: "Test" };

    mocks.save.mockResolvedValue({ ok: true });

    await expect(saveCustomerProfileAction(input))
      .resolves.toEqual({ ok: true });

    expect(mocks.save).toHaveBeenCalledExactlyOnceWith(input);
  });

  it.each([
    "VALIDATION_ERROR",
    "EMAIL_CHANGE_NOT_ALLOWED",
  ])("preserves controlled error %s", async (code) => {
    mocks.save.mockResolvedValue({
      ok: false,
      code,
    });

    await expect(saveCustomerProfileAction({}))
      .resolves.toEqual({
        ok: false,
        code,
      });
  });

  it.each([
    "UNAUTHORIZED",
    "EMAIL_NOT_VERIFIED",
  ])("handles authorization error %s", async (code) => {
    mocks.save.mockRejectedValue(new Error(code));

    await expect(saveCustomerProfileAction({}))
      .resolves.toEqual({
        ok: false,
        code,
      });
  });

  it("does not expose internal database errors", async () => {
    const log = vi.spyOn(console, "error")
      .mockImplementation(() => {});

    mocks.save.mockRejectedValue(
      new Error("INTERNAL_DATABASE_DETAILS"),
    );

    await expect(saveCustomerProfileAction({}))
      .resolves.toEqual({
        ok: false,
        code: "SAVE_FAILED",
      });

    expect(log).toHaveBeenCalledWith(
      "Customer profile persistence failed",
    );
  });

  it("handles unexpected non-Error failures", async () => {
    vi.spyOn(console, "error")
      .mockImplementation(() => {});

    mocks.save.mockRejectedValue("UNEXPECTED_FAILURE");

    await expect(saveCustomerProfileAction({}))
      .resolves.toEqual({
        ok: false,
        code: "SAVE_FAILED",
      });
  });
});
