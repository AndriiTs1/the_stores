import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { consume, csrf } = vi.hoisted(() => ({
  consume: vi.fn(),
  csrf: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("./auth-throttle-reset", () => ({
  resetAuthAccountThrottle: vi.fn(),
}));

vi.mock("./auth-throttle-state", () => ({
  authThrottleRequestState: {
    get: vi.fn(),
    set: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("./auth-throttle", () => ({
  consumeAuthAccountAttempt: consume,
}));

vi.mock("better-auth/api", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("better-auth/api")>();

  return {
    ...actual,
    formCsrfMiddleware: csrf,
    createAuthMiddleware: (
      options: { use: Array<(ctx: unknown) => Promise<void>> },
      handler: (ctx: unknown) => Promise<unknown>,
    ) => async (ctx: unknown) => {
      for (const middleware of options.use) {
        await middleware(ctx);
      }

      return handler(ctx);
    },
  };
});

import { authThrottlePlugin } from "./auth-throttle-plugin";
import { authThrottleRequestState } from "./auth-throttle-state";
import { resetAuthAccountThrottle } from "./auth-throttle-reset";


const hook = authThrottlePlugin.hooks.before[0];

function context(path: string, body?: unknown) {
  return {
    path,
    body,
    context: {
      password: {
        config: {
          minPasswordLength: 15,
          maxPasswordLength: 128,
        },
      },
    },
  } as Parameters<typeof hook.handler>[0];
}

function matcherContext(path: string) {
  return {
    path,
    headers: new Headers(),
  } as Parameters<typeof hook.matcher>[0];
}

describe("authThrottlePlugin", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    csrf.mockResolvedValue(undefined);
    consume.mockResolvedValue({
      allowed: true,
      snapshot: {
        count: 1,
        expiresAt: new Date("2026-12-15T12:00:00.000Z"),
        generation: "11111111-1111-4111-8111-111111111111",
      },
    });
  });

  it("matches email sign-in", () => {
    expect(hook.matcher(matcherContext("/sign-in/email")))
      .toBe(true);
  });

  it.each([
    "/get-session",
    "/sign-out",
    "/sign-up/email",
    "/reset-password",
    "/request-password-reset",
    "/update-user",
  ])("does not intercept %s", (path) => {
    expect(hook.matcher(matcherContext(path))).toBe(false);
  });

  it("allows an available attempt", async () => {
    await expect(hook.handler(context(
      "/sign-in/email",
      { email: "customer@example.invalid", password: "test" },
    ))).resolves.toBeUndefined();

    expect(consume).toHaveBeenCalledExactlyOnceWith(
      "customer@example.invalid",
    );
  });

  it("rejects an exhausted account limit", async () => {
    consume.mockResolvedValue({ allowed: false });

    await expect(hook.handler(context(
      "/sign-in/email",
      { email: "customer@example.invalid", password: "test" },
    ))).rejects.toMatchObject({
      status: "TOO_MANY_REQUESTS",
    });
  });

  it.each([
    undefined,
    "",
    "invalid-email",
    123,
    "a".repeat(255) + "@example.invalid",
  ])("rejects invalid email input", async (email) => {
    await expect(hook.handler(context(
      "/sign-in/email",
      { email, password: "test" },
    ))).rejects.toMatchObject({
      status: "BAD_REQUEST",
    });

    expect(consume).not.toHaveBeenCalled();
  });

  it.each([
    undefined,
    null,
    "",
    123,
    {},
  ])("rejects invalid password input: %j", async (password) => {
    await expect(hook.handler(context(
      "/sign-in/email",
      { email: "customer@example.invalid", password },
    ))).rejects.toMatchObject({
      status: "BAD_REQUEST",
    });

    expect(consume).not.toHaveBeenCalled();
  });

  it("rejects an oversized password before consuming an attempt", async () => {
    await expect(hook.handler(context(
      "/sign-in/email",
      {
        email: "customer@example.invalid",
        password: "a".repeat(129),
      },
    ))).rejects.toMatchObject({
      status: "BAD_REQUEST",
    });

    expect(consume).not.toHaveBeenCalled();
  });

  it("accepts the maximum configured password length", async () => {
    await hook.handler(context(
      "/sign-in/email",
      {
        email: "customer@example.invalid",
        password: "a".repeat(128),
      },
    ));

    expect(consume).toHaveBeenCalledTimes(1);
  });

  it("does not enforce new-password minimum on existing credentials", async () => {
    await hook.handler(context(
      "/sign-in/email",
      {
        email: "customer@example.invalid",
        password: "legacy123",
      },
    ));

    expect(consume).toHaveBeenCalledTimes(1);
  });

  it("does not consume attempts when CSRF rejects", async () => {
    csrf.mockRejectedValue(new Error("CSRF_REJECTED"));

    await expect(hook.handler(context(
      "/sign-in/email",
      { email: "customer@example.invalid", password: "test" },
    ))).rejects.toThrow("CSRF_REJECTED");

    expect(consume).not.toHaveBeenCalled();
  });

  it("checks CSRF before consuming an attempt", async () => {
    await hook.handler(context(
      "/sign-in/email",
      { email: "customer@example.invalid", password: "test" },
    ));

    expect(csrf.mock.invocationCallOrder[0])
      .toBeLessThan(consume.mock.invocationCallOrder[0]);
  });

  it("does not bypass database failures", async () => {
    consume.mockRejectedValue(new Error("DATABASE_FAILURE"));

    await expect(hook.handler(context(
      "/sign-in/email",
      { email: "customer@example.invalid", password: "test" },
    ))).rejects.toThrow("DATABASE_FAILURE");
  });
});


describe("before hook request snapshot", () => {
  const setState = vi.mocked(authThrottleRequestState.set);

  const snapshot = {
    count: 3,
    expiresAt: new Date("2026-12-15T12:00:00.000Z"),
    generation: "22222222-2222-4222-8222-222222222222",
  };

  const validBody = {
    email: "Customer@Example.invalid",
    password: "synthetic-password",
  };

  beforeEach(() => {
    vi.resetAllMocks();
    csrf.mockResolvedValue(undefined);
    setState.mockResolvedValue(undefined);
    consume.mockResolvedValue({
      allowed: true,
      snapshot,
    });
  });

  it("stores only the normalized email and complete snapshot", async () => {
    await hook.handler(context("/sign-in/email", validBody));

    expect(setState.mock.calls).toEqual([
      [null],
      [{
        email: "customer@example.invalid",
        snapshot,
      }],
    ]);
  });

  it("checks CSRF, clears state, consumes and stores in order", async () => {
    await hook.handler(context("/sign-in/email", validBody));

    const [clearOrder, storeOrder] =
      setState.mock.invocationCallOrder;

    expect(csrf.mock.invocationCallOrder[0])
      .toBeLessThan(clearOrder);

    expect(clearOrder)
      .toBeLessThan(consume.mock.invocationCallOrder[0]);

    expect(consume.mock.invocationCallOrder[0])
      .toBeLessThan(storeOrder);
  });

  it("does not store a snapshot for a denied attempt", async () => {
    consume.mockResolvedValue({ allowed: false });

    await expect(
      hook.handler(context("/sign-in/email", validBody)),
    ).rejects.toMatchObject({
      status: "TOO_MANY_REQUESTS",
    });

    expect(setState.mock.calls).toEqual([[null]]);
  });

  it("clears previous state before rejecting invalid email", async () => {
    await expect(hook.handler(context("/sign-in/email", {
      ...validBody,
      email: "invalid",
    }))).rejects.toMatchObject({
      status: "BAD_REQUEST",
    });

    expect(setState.mock.calls).toEqual([[null]]);
    expect(consume).not.toHaveBeenCalled();
  });

  it("clears previous state before rejecting invalid password", async () => {
    await expect(hook.handler(context("/sign-in/email", {
      ...validBody,
      password: "",
    }))).rejects.toMatchObject({
      status: "BAD_REQUEST",
    });

    expect(setState.mock.calls).toEqual([[null]]);
    expect(consume).not.toHaveBeenCalled();
  });

  it("does not store a snapshot after a database failure", async () => {
    consume.mockRejectedValue(new Error("DATABASE_FAILURE"));

    await expect(
      hook.handler(context("/sign-in/email", validBody)),
    ).rejects.toThrow("DATABASE_FAILURE");

    expect(setState.mock.calls).toEqual([[null]]);
  });

  it("does not enter the handler when CSRF rejects", async () => {
    csrf.mockRejectedValue(new Error("CSRF_REJECTED"));

    await expect(
      hook.handler(context("/sign-in/email", validBody)),
    ).rejects.toThrow("CSRF_REJECTED");

    expect(setState).not.toHaveBeenCalled();
    expect(consume).not.toHaveBeenCalled();
  });
});


describe("after hook successful sign-in", () => {
  const after = authThrottlePlugin.hooks.after[0];

  const getState = vi.mocked(authThrottleRequestState.get);
  const setState = vi.mocked(authThrottleRequestState.set);
  const reset = vi.mocked(resetAuthAccountThrottle);

  const attempt = {
    email: "customer@example.invalid",
    snapshot: {
      count: 3,
      expiresAt: new Date("2026-12-15T12:00:00.000Z"),
      generation: "22222222-2222-4222-8222-222222222222",
    },
  };

  function successContext() {
    const user = {
      id: "synthetic-user",
      email: attempt.email,
    };

    const session = {
      userId: user.id,
      token: "synthetic-session-token",
      expiresAt: new Date(Date.now() + 60_000),
    };

    return {
      path: "/sign-in/email",
      body: {
        email: "Customer@Example.invalid",
      },
      context: {
        returned: {
          redirect: false,
          token: session.token,
          user: { ...user },
        },
        newSession: {
          session,
          user,
        },
        logger: {
          error: vi.fn(),
        },
      },
    };
  }

  async function execute(ctx: ReturnType<typeof successContext>) {
    return after.handler(
      ctx as unknown as Parameters<typeof after.handler>[0],
    );
  }

  beforeEach(() => {
    vi.resetAllMocks();
    getState.mockResolvedValue(attempt);
    setState.mockResolvedValue(undefined);
    reset.mockResolvedValue(true);
  });

  it("matches email sign-in", () => {
    expect(after.matcher(matcherContext("/sign-in/email")))
      .toBe(true);
  });

  it.each([
    "/get-session",
    "/sign-out",
    "/sign-up/email",
    "/reset-password",
    "/request-password-reset",
    "/update-user",
  ])("does not intercept %s", (path) => {
    expect(after.matcher(matcherContext(path))).toBe(false);
  });

  it("resets the exact snapshot after successful sign-in", async () => {
    await execute(successContext());

    expect(reset).toHaveBeenCalledExactlyOnceWith(
      attempt.email,
      attempt.snapshot,
    );

    expect(setState).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("clears request state before resetting", async () => {
    await execute(successContext());

    expect(getState.mock.invocationCallOrder[0])
      .toBeLessThan(setState.mock.invocationCallOrder[0]);

    expect(setState.mock.invocationCallOrder[0])
      .toBeLessThan(reset.mock.invocationCallOrder[0]);
  });

  it("accepts successful sign-in with a callback redirect", async () => {
    const ctx = successContext();
    ctx.context.returned.redirect = true;

    await execute(ctx);

    expect(reset).toHaveBeenCalledExactlyOnceWith(
      attempt.email,
      attempt.snapshot,
    );
  });

  it("preserves successful sign-in when snapshot is stale", async () => {
    reset.mockResolvedValue(false);

    await expect(execute(successContext()))
      .resolves.toBeUndefined();

    expect(reset).toHaveBeenCalledTimes(1);
    expect(setState).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("does not reset without a recorded attempt", async () => {
    getState.mockResolvedValue(null);

    await execute(successContext());

    expect(reset).not.toHaveBeenCalled();
    expect(setState).toHaveBeenCalledExactlyOnceWith(null);
  });


  it("rejects failed authentication", async () => {
    const ctx = successContext();

    Object.assign(ctx.context, {
      returned: new Error("INVALID_CREDENTIALS"),
    });

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
    expect(setState).toHaveBeenCalledExactlyOnceWith(null);
  });

  it.each([
    "INVALID_EMAIL_OR_PASSWORD",
    "EMAIL_NOT_VERIFIED",
    "FAILED_TO_CREATE_SESSION",
  ])("does not reset after %s", async (code) => {
    const ctx = successContext();

    Object.assign(ctx.context, {
      returned: { code, message: "Synthetic error" },
    });

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
    expect(setState).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("does not reset without a new session", async () => {
    const ctx = successContext();

    Object.assign(ctx.context, {
      newSession: null,
    });

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("does not reset during a pending two-factor challenge", async () => {
    const ctx = successContext();

    Object.assign(ctx.context, {
      returned: {
        twoFactorRedirect: true,
        twoFactorMethods: ["totp"],
      },
      newSession: null,
    });

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("does not reset a provisional two-factor session", async () => {
    const ctx = successContext();

    Object.assign(ctx.context.newSession.user, {
      twoFactorEnabled: true,
    });

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("rejects a mismatched input email", async () => {
    const ctx = successContext();
    ctx.body.email = "other@example.invalid";

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("rejects a mismatched session email", async () => {
    const ctx = successContext();

    ctx.context.newSession.user.email =
      "other@example.invalid";

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("rejects a mismatched returned email", async () => {
    const ctx = successContext();

    ctx.context.returned.user.email =
      "other@example.invalid";

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("rejects a mismatched returned user identity", async () => {
    const ctx = successContext();
    ctx.context.returned.user.id = "other-user";

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("rejects a mismatched session owner", async () => {
    const ctx = successContext();
    ctx.context.newSession.session.userId = "other-user";

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("rejects a mismatched session token", async () => {
    const ctx = successContext();
    ctx.context.returned.token = "other-token";

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("rejects an expired session", async () => {
    const ctx = successContext();

    ctx.context.newSession.session.expiresAt =
      new Date(Date.now() - 60_000);

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("rejects an invalid session expiration", async () => {
    const ctx = successContext();

    ctx.context.newSession.session.expiresAt =
      new Date(NaN);

    await execute(ctx);

    expect(reset).not.toHaveBeenCalled();
  });

  it("preserves successful sign-in when reset fails", async () => {
    const ctx = successContext();

    reset.mockRejectedValue(
      new Error("SYNTHETIC_DATABASE_FAILURE"),
    );

    await expect(execute(ctx))
      .resolves.toBeUndefined();

    expect(reset).toHaveBeenCalledTimes(1);

    expect(setState)
      .toHaveBeenCalledExactlyOnceWith(null);

    expect(ctx.context.logger.error)
      .toHaveBeenCalledExactlyOnceWith(
        "Account throttle reset failed",
      );
  });
});
