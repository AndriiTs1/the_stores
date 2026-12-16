import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  betterAuth,
  type BetterAuthPlugin,
} from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { memoryAdapter } from "better-auth/adapters/memory";

vi.mock("server-only", () => ({}));

const { consume, reset } = vi.hoisted(() => ({
  consume: vi.fn(),
  reset: vi.fn(),
}));

vi.mock("./auth-throttle", () => ({
  consumeAuthAccountAttempt: consume,
}));

vi.mock("./auth-throttle-reset", () => ({
  resetAuthAccountThrottle: reset,
}));

import { authThrottlePlugin } from "./auth-throttle-plugin";
import { authThrottleRequestState } from "./auth-throttle-state";


const email = "customer@example.invalid";
const password = "synthetic-test-password";

const snapshot = {
  count: 3,
  expiresAt: new Date(Date.now() + 900_000),
  generation: "11111111-1111-4111-8111-111111111111",
};

async function createTestAuth(
  before?: ReturnType<typeof createAuthMiddleware>,
  extraPlugins: BetterAuthPlugin[] = [],
) {
  const auth = betterAuth({
    secret: "synthetic-test-secret-not-for-production-123456789",
    baseURL: "http://localhost:3000",
    database: memoryAdapter({
      user: [],
      session: [],
      account: [],
      verification: [],
    }),
    rateLimit: {
      enabled: false,
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
    },
    plugins: [authThrottlePlugin, ...extraPlugins],
    ...(before ? { hooks: { before } } : {}),
  });

  await auth.api.signUpEmail({
    body: {
      name: "Synthetic Customer",
      email,
      password,
    },
  });

  return auth;
}

describe("Account throttle plugin integration", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    consume.mockResolvedValue({
      allowed: true,
      snapshot,
    });

    reset.mockResolvedValue(true);
  });

  it("resets the exact snapshot after real successful sign-in", async () => {
    const auth = await createTestAuth();

    const result = await auth.api.signInEmail({
      body: { email, password },
    });

    expect(result.user.email).toBe(email);
    expect(result.token).toBeTruthy();

    expect(consume)
      .toHaveBeenCalledExactlyOnceWith(email);

    expect(reset)
      .toHaveBeenCalledExactlyOnceWith(email, snapshot);
  });

  it("preserves the counter after an incorrect password", async () => {
    const auth = await createTestAuth();

    await expect(
      auth.api.signInEmail({
        body: {
          email,
          password: "incorrect-synthetic-password",
        },
      }),
    ).rejects.toMatchObject({
      status: "UNAUTHORIZED",
    });

    expect(consume)
      .toHaveBeenCalledExactlyOnceWith(email);

    expect(reset).not.toHaveBeenCalled();
  });

  it("preserves the counter for an unknown account", async () => {
    const auth = await createTestAuth();

    const unknownEmail = "unknown@example.invalid";

    await expect(
      auth.api.signInEmail({
        body: {
          email: unknownEmail,
          password,
        },
      }),
    ).rejects.toMatchObject({
      status: "UNAUTHORIZED",
    });

    expect(consume)
      .toHaveBeenCalledExactlyOnceWith(unknownEmail);

    expect(reset).not.toHaveBeenCalled();
  });

  it("blocks sign-in when the account limit is exhausted", async () => {
    const auth = await createTestAuth();

    consume.mockResolvedValue({
      allowed: false,
    });

    await expect(
      auth.api.signInEmail({
        body: { email, password },
      }),
    ).rejects.toMatchObject({
      status: "TOO_MANY_REQUESTS",
    });

    expect(consume)
      .toHaveBeenCalledExactlyOnceWith(email);

    expect(reset).not.toHaveBeenCalled();
  });
});


describe("Nested account throttle integration", () => {
  const innerSnapshot = {
    ...snapshot,
    count: 4,
    generation: "22222222-2222-4222-8222-222222222222",
  };

  beforeEach(() => {
    vi.resetAllMocks();
    reset.mockResolvedValue(true);
  });

  it.each([
    "failed",
    "successful",
    "blocked",
  ] as const)(
    "preserves the outer snapshot when nested sign-in is %s",
    async (scenario) => {
      let nested = false;

      const before = createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email" || nested) return;

        nested = true;

        try {
          if (scenario === "successful") {
            const result = await auth.api.signInEmail({
              body: { email, password },
            });

            expect(result.token).toBeTruthy();
          } else {
            await expect(
              auth.api.signInEmail({
                body: {
                  email,
                  password: scenario === "failed"
                    ? "incorrect-synthetic-password"
                    : password,
                },
              }),
            ).rejects.toMatchObject({
              status: scenario === "blocked"
                ? "TOO_MANY_REQUESTS"
                : "UNAUTHORIZED",
            });
          }
        } finally {
          nested = false;
        }
      });

      const auth = await createTestAuth(before);

      consume
        .mockResolvedValueOnce(
          scenario === "blocked"
            ? { allowed: false }
            : { allowed: true, snapshot: innerSnapshot },
        )
        .mockResolvedValueOnce({
          allowed: true,
          snapshot,
        });

      const result = await auth.api.signInEmail({
        body: { email, password },
      });

      expect(result.token).toBeTruthy();
      expect(consume).toHaveBeenCalledTimes(2);

      if (scenario === "successful") {
        expect(reset).toHaveBeenCalledTimes(2);

        expect(reset).toHaveBeenNthCalledWith(
          1,
          email,
          innerSnapshot,
        );

        expect(reset).toHaveBeenNthCalledWith(
          2,
          email,
          snapshot,
        );
      } else {
        expect(reset).toHaveBeenCalledExactlyOnceWith(
          email,
          snapshot,
        );
      }
    },
  );
});


describe("Stored snapshot isolation", () => {
  const innerSnapshot = {
    ...snapshot,
    count: 4,
    generation: "33333333-3333-4333-8333-333333333333",
  };

  beforeEach(() => {
    vi.resetAllMocks();
    reset.mockResolvedValue(true);
  });

  it.each([
    "failed",
    "successful",
    "blocked",
  ] as const)(
    "preserves an already stored outer snapshot when nested sign-in is %s",
    async (scenario) => {
      let nested = false;
      let outerChecks = 0;

      const probePlugin = {
        id: "synthetic-nested-sign-in-probe",
        hooks: {
          before: [{
            matcher: (ctx) => ctx.path === "/sign-in/email",
            handler: createAuthMiddleware(async () => {
              if (nested) return;

              expect(await authThrottleRequestState.get())
                .toEqual({ email, snapshot });

              outerChecks += 1;
              nested = true;

              try {
                if (scenario === "successful") {
                  const result = await auth.api.signInEmail({
                    body: { email, password },
                  });

                  expect(result.token).toBeTruthy();
                } else {
                  await expect(
                    auth.api.signInEmail({
                      body: {
                        email,
                        password: scenario === "failed"
                          ? "incorrect-synthetic-password"
                          : password,
                      },
                    }),
                  ).rejects.toMatchObject({
                    status: scenario === "blocked"
                      ? "TOO_MANY_REQUESTS"
                      : "UNAUTHORIZED",
                  });
                }
              } finally {
                nested = false;
              }

              expect(await authThrottleRequestState.get())
                .toEqual({ email, snapshot });

              outerChecks += 1;
            }),
          }],
        },
      } satisfies BetterAuthPlugin;

      const auth = await createTestAuth(
        undefined,
        [probePlugin],
      );

      consume
        .mockResolvedValueOnce({
          allowed: true,
          snapshot,
        })
        .mockResolvedValueOnce(
          scenario === "blocked"
            ? { allowed: false }
            : { allowed: true, snapshot: innerSnapshot },
        );

      const result = await auth.api.signInEmail({
        body: { email, password },
      });

      expect(result.token).toBeTruthy();
      expect(outerChecks).toBe(2);
      expect(consume).toHaveBeenCalledTimes(2);

      if (scenario === "successful") {
        expect(reset).toHaveBeenCalledTimes(2);

        expect(reset).toHaveBeenNthCalledWith(
          1,
          email,
          innerSnapshot,
        );

        expect(reset).toHaveBeenNthCalledWith(
          2,
          email,
          snapshot,
        );
      } else {
        expect(reset).toHaveBeenCalledExactlyOnceWith(
          email,
          snapshot,
        );
      }
    },
  );
});
