import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth", () => ({
  auth: {
    api: { getSession: mocks.getSession },
    $context: Promise.resolve({ secret: "test-secret-at-least-32-characters-long" }),
  },
}));

import { getAccountPanelState, getAccountView, requireCustomerForView, viewBelongsToSession } from "./account-panel-state";

const customer = (id: string, emailVerified = true) => ({
  user: { id: `user-${id}`, email: `${id}@example.invalid`, emailVerified },
  session: { id: `session-${id}`, token: `token-${id}`, userId: `user-${id}` },
});

beforeEach(() => {
  mocks.getSession.mockReset();
});

describe("account view of the request's session", () => {
  it("customer A's page stops matching once customer B is signed in", async () => {
    mocks.getSession.mockResolvedValue(customer("a"));
    const view = await getAccountView();
    expect(view.state).toBe("AUTHORIZED");
    expect(await viewBelongsToSession(view.binding)).toBe(true);

    mocks.getSession.mockResolvedValue(customer("b"));
    expect(await getAccountPanelState()).toBe("AUTHORIZED");
    expect(await viewBelongsToSession(view.binding)).toBe(false);
  });

  it("the binding carries no token, email, user id or session id", async () => {
    mocks.getSession.mockResolvedValue(customer("a"));
    const { binding } = await getAccountView();
    for (const secret of ["token-a", "a@example.invalid", "user-a", "session-a"]) {
      expect(binding).not.toContain(secret);
    }
  });

  it("unverified email: bound to its session too", async () => {
    mocks.getSession.mockResolvedValue(customer("a", false));
    const view = await getAccountView();
    expect(view.state).toBe("EMAIL_NOT_VERIFIED");
    expect(await viewBelongsToSession(view.binding)).toBe(true);
  });

  it("guest: no binding, nothing matches", async () => {
    mocks.getSession.mockResolvedValue(customer("a"));
    const { binding } = await getAccountView();
    mocks.getSession.mockResolvedValue(null);
    expect(await getAccountView()).toEqual({ state: "GUEST", binding: null });
    expect(await viewBelongsToSession(binding)).toBe(false);
  });

  it("session lookup fails: LOAD_FAILED, no binding, nothing matches", async () => {
    const logger = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getSession.mockImplementation(async () => {
      throw new Error("db down");
    });
    expect(await getAccountView()).toEqual({ state: "LOAD_FAILED", binding: null });
    expect(await viewBelongsToSession("x.y")).toBe(false);
    logger.mockRestore();
  });

  describe("requireCustomerForView (profile writes)", () => {
    it("returns the identity of the session the page was rendered for", async () => {
      mocks.getSession.mockResolvedValue(customer("a"));
      const { binding } = await getAccountView();
      expect(await requireCustomerForView(binding)).toEqual({ userId: "user-a", email: "a@example.invalid" });
    });

    it("customer A's page cannot write while customer B is signed in", async () => {
      mocks.getSession.mockResolvedValue(customer("a"));
      const { binding } = await getAccountView();
      mocks.getSession.mockResolvedValue(customer("b"));
      await expect(requireCustomerForView(binding)).rejects.toThrow("VIEW_SESSION_MISMATCH");
    });

    it("a page of an earlier session of the same customer cannot write", async () => {
      mocks.getSession.mockResolvedValue(customer("a"));
      const { binding } = await getAccountView();
      mocks.getSession.mockResolvedValue({ ...customer("a"), session: { id: "session-a-renewed", token: "t", userId: "user-a" } });
      await expect(requireCustomerForView(binding)).rejects.toThrow("VIEW_SESSION_MISMATCH");
    });

    it.each([undefined, null, "", "x.y", 42, {}])("rejects a missing or malformed binding %s", async (binding) => {
      mocks.getSession.mockResolvedValue(customer("a"));
      await expect(requireCustomerForView(binding)).rejects.toThrow("VIEW_SESSION_MISMATCH");
    });

    it("rejects a forged binding (one character changed)", async () => {
      mocks.getSession.mockResolvedValue(customer("a"));
      const { binding } = await getAccountView();
      const forged = binding!.slice(0, -1) + (binding!.endsWith("A") ? "B" : "A");
      await expect(requireCustomerForView(forged)).rejects.toThrow("VIEW_SESSION_MISMATCH");
    });

    it("guest, unverified email and an unreadable session are refused before any binding check", async () => {
      mocks.getSession.mockResolvedValue(null);
      await expect(requireCustomerForView("x")).rejects.toThrow("UNAUTHORIZED");
      mocks.getSession.mockResolvedValue(customer("a", false));
      const { binding } = await getAccountView();
      await expect(requireCustomerForView(binding)).rejects.toThrow("EMAIL_NOT_VERIFIED");
      const logger = vi.spyOn(console, "error").mockImplementation(() => {});
      mocks.getSession.mockImplementation(async () => {
        throw new Error("db down");
      });
      await expect(requireCustomerForView(binding)).rejects.toThrow("SESSION_UNAVAILABLE");
      logger.mockRestore();
    });

    it("identity and binding come from one session read", async () => {
      mocks.getSession.mockResolvedValue(customer("a"));
      const { binding } = await getAccountView();
      mocks.getSession.mockClear();
      await requireCustomerForView(binding);
      expect(mocks.getSession).toHaveBeenCalledTimes(1);
    });
  });
});
