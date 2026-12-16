import { loadEnvConfig } from "@next/env";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { describe, expect, it } from "vitest";
import {
  assertDatabaseOperation,
} from "../../prisma/database-environment-guard";

describe.runIf(
  process.env.RUN_AUTH_THROTTLE_HTTP_DEV_TESTS === "1",
)("Account throttle HTTP DEV acceptance", () => {
  it("persists a failed HTTP sign-in attempt", async () => {
    loadEnvConfig(process.cwd(), true);

    assertDatabaseOperation(process.env, "development");

    expect(process.env.VERCEL).toBeFalsy();
    expect(process.env.VERCEL_ENV).toBeFalsy();

    const base = "http://localhost:3000";

    expect([base, `${base}/`]).toContain(
      process.env.BETTER_AUTH_URL,
    );

    const email =
      `throttle-http-${randomUUID()}@example.invalid`;

    const { createAuthThrottleKey } =
      await import("./auth-throttle-key");

    const key = createAuthThrottleKey(email);

    const { db } = await import("./db");

    let cleanupAllowed = false;

    try {
      expect(await db.user.findUnique({
        where: { email },
        select: { id: true },
      })).toBeNull();

      expect(await db.authThrottle.findUnique({
        where: { key },
      })).toBeNull();

      cleanupAllowed = true;

      await delay(11000);

      const startedAt = Date.now();

      const response = await fetch(
        `${base}/api/auth/sign-in/email`,
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(30000),
          headers: {
            "Content-Type": "application/json",
            Origin: base,
          },
          body: JSON.stringify({
            email,
            password: "synthetic-http-test-password",
          }),
        },
      );

      expect(response.status).toBe(401);

      const body = await response.json();

      expect(body.code).toBe("INVALID_EMAIL_OR_PASSWORD");
      expect(body.token).toBeUndefined();

      expect(
        response.headers.get("set-cookie") ?? "",
      ).not.toMatch(/session_token/i);

      const row = await db.authThrottle.findUniqueOrThrow({
        where: { key },
      });

      expect(row.count).toBe(1);

      expect(row.generation).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );

      expect(row.expiresAt.getTime())
        .toBeGreaterThan(startedAt + 840000);

      expect(row.expiresAt.getTime())
        .toBeLessThanOrEqual(Date.now() + 960000);

      expect(await db.user.findUnique({
        where: { email },
        select: { id: true },
      })).toBeNull();

      console.log("PASS: Real HTTP sign-in rejected");
      console.log("PASS: Account throttle persisted");
      console.log("PASS: Exact counter value");
      console.log("PASS: Generation and expiration");
      console.log("PASS: No session token issued");
      console.log("PASS: No user created");
    } finally {
      try {
        if (cleanupAllowed) {
          await db.authThrottle.deleteMany({
            where: { key },
          });

          expect(await db.authThrottle.findUnique({
            where: { key },
          })).toBeNull();

          console.log("PASS: Synthetic throttle record removed");
        }
      } finally {
        await db.$disconnect();
      }
    }
  }, 60000);
});
