import "server-only";

import type { BetterAuthPlugin } from "better-auth";
import {
  APIError,
  createAuthMiddleware,
  formCsrfMiddleware,
} from "better-auth/api";
import { z } from "zod";
import { consumeAuthAccountAttempt } from "./auth-throttle";
import { authThrottleRequestState } from "./auth-throttle-state";
import { resetAuthAccountThrottle } from "./auth-throttle-reset";

const emailSchema = z.email().max(254);

const successfulSignInSchema = z.object({
  redirect: z.boolean(),
  token: z.string().min(1),
  user: z.object({
    id: z.string().min(1),
    email: emailSchema,
    twoFactorEnabled: z.literal(false).optional(),
  }),
  twoFactorRedirect: z.literal(false).optional(),
});


export const authThrottlePlugin = {
  id: "account-throttle",
  hooks: {
    before: [
      {
        matcher: (ctx) => ctx.path === "/sign-in/email",
        handler: createAuthMiddleware(
          { use: [formCsrfMiddleware] },
          async (ctx) => {
            await authThrottleRequestState.set(null);

            const email = emailSchema.safeParse(
              ctx.body?.email,
            );

            if (!email.success) {
              throw new APIError("BAD_REQUEST", {
                message: "Invalid email",
                code: "INVALID_EMAIL",
              });
            }

            const password = ctx.body?.password;

            if (
              typeof password !== "string" ||
              password.length === 0
            ) {
              throw new APIError("BAD_REQUEST", {
                message: "Invalid password",
                code: "INVALID_PASSWORD",
              });
            }

            if (
              password.length >
              ctx.context.password.config.maxPasswordLength
            ) {
              throw new APIError("BAD_REQUEST", {
                message: "Password is too long",
                code: "PASSWORD_TOO_LONG",
              });
            }

            const result = await consumeAuthAccountAttempt(
              email.data,
            );

            if (!result.allowed) {
              throw new APIError("TOO_MANY_REQUESTS", {
                message: "Too many attempts. Try again later.",
                code: "TOO_MANY_REQUESTS",
              });
            }

            await authThrottleRequestState.set({
              email: email.data.toLowerCase(),
              snapshot: result.snapshot,
            });
          },
        ),
      },
    ],
    after: [
      {
        matcher: (ctx) => ctx.path === "/sign-in/email",
        handler: createAuthMiddleware(
          { use: [] },
          async (ctx) => {
            const attempt = await authThrottleRequestState.get();

            await authThrottleRequestState.set(null);

            if (!attempt) return;

            const returned = ctx.context.returned;

            if (returned instanceof APIError) return;

            const result =
              successfulSignInSchema.safeParse(returned);

            if (!result.success) return;

            const newSession = ctx.context.newSession;

            if (!newSession) return;

            const { session, user } = newSession;

            const inputEmail = emailSchema.safeParse(
              ctx.body?.email,
            );

            if (!inputEmail.success) return;

            if (
              "twoFactorEnabled" in user &&
              user.twoFactorEnabled !== false &&
              user.twoFactorEnabled !== undefined
            ) return;

            if (
              inputEmail.data.toLowerCase() !== attempt.email ||
              user.email.toLowerCase() !== attempt.email ||
              result.data.user.email.toLowerCase() !== attempt.email ||
              result.data.user.id !== user.id ||
              session.userId !== user.id ||
              result.data.token !== session.token ||
              !(session.expiresAt instanceof Date) ||
              !Number.isFinite(session.expiresAt.getTime()) ||
              session.expiresAt.getTime() <= Date.now()
            ) return;

            try {
              await resetAuthAccountThrottle(
                attempt.email,
                attempt.snapshot,
              );
            } catch {
              ctx.context.logger.error(
                "Account throttle reset failed",
              );
            }
          },
        ),
      },
    ],
  },
} satisfies BetterAuthPlugin;
