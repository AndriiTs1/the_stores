import { betterAuth } from "better-auth";
import { authThrottlePlugin } from "./auth-throttle-plugin";
import { signOutRevocation } from "./auth-sign-out-hook";
import {
  assertDatabaseOperation,
  localDatabaseEnvironment,
} from "../../prisma/database-environment-guard";

import { prismaAdapter } from "better-auth/adapters/prisma";
import { db } from "@/lib/db";
import { resolveAuthOrigins, resolveAuthBaseURL } from "@/lib/auth-origins";

const localDevelopment =
  process.env.NODE_ENV === "development" &&
  !process.env.VERCEL &&
  !process.env.VERCEL_ENV;

if (localDevelopment) {
  assertDatabaseOperation(process.env, localDatabaseEnvironment(process.env));
}

export const auth = betterAuth({
  plugins: localDevelopment ? [authThrottlePlugin] : [],

  baseURL: resolveAuthBaseURL(),
  trustedOrigins: resolveAuthOrigins(),
  database: prismaAdapter(db, {
    provider: "postgresql",
  }),
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 10,
    max: 100,
  },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
  // Sign-out answers 200 only once the session is confirmed gone (auth-sign-out-hook.ts).
  hooks: {
    before: signOutRevocation,
  },
});
