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

import { getAccountPanelState, getAccountView, viewBelongsToSession } from "./account-panel-state";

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
});
