import { describe, expect, it } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createAuthMiddleware } from "better-auth/api";
import {
  getCurrentAuthEndpointContext,
  getCurrentRequestState,
} from "@better-auth/core/context";

describe("Better Auth endpoint isolation", () => {
  it("isolates nested sign-in endpoints within shared request state", async () => {
    const before = new Map<string, object>();
    const after = new Map<string, object>();
    const requestStates = new Map<string, object>();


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
        disableSignUp: true,
      },
      hooks: {
        before: createAuthMiddleware(async (ctx) => {
          if (ctx.path !== "/sign-in/email") return;

          const email = String(ctx.body?.email);

          before.set(
            email,
            getCurrentAuthEndpointContext(),
          );

          requestStates.set(
            email,
            await getCurrentRequestState(),
          );

          if (email === "outer@example.invalid") {
            await nestedSignIn();
          }
        }),
        after: createAuthMiddleware(async (ctx) => {
          if (ctx.path !== "/sign-in/email") return;

          after.set(
            String(ctx.body?.email),
            getCurrentAuthEndpointContext(),
          );
        }),
      },
    });

    const nestedSignIn = async () => {
      await expect(
        auth.api.signInEmail({
          body: {
            email: "inner@example.invalid",
            password: "synthetic-test-password",
          },
        }),
      ).rejects.toMatchObject({
        status: "UNAUTHORIZED",
      });
    };

    await expect(
      auth.api.signInEmail({
        body: {
          email: "outer@example.invalid",
          password: "synthetic-test-password",
        },
      }),
    ).rejects.toMatchObject({
      status: "UNAUTHORIZED",
    });

    const outer = "outer@example.invalid";
    const inner = "inner@example.invalid";

    expect(before.size).toBe(2);
    expect(after.size).toBe(2);
    expect(requestStates.size).toBe(2);

    expect(requestStates.get(outer))
      .toBe(requestStates.get(inner));

    expect(before.get(outer))
      .not.toBe(before.get(inner));

    expect(before.get(outer))
      .toBe(after.get(outer));

    expect(before.get(inner))
      .toBe(after.get(inner));
  });
});
