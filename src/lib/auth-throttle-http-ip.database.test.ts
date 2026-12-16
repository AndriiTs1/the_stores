import { loadEnvConfig } from "@next/env";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { describe, expect, it } from "vitest";
import {
  assertDatabaseOperation,
} from "../../prisma/database-environment-guard";

describe.runIf(
  process.env.RUN_AUTH_THROTTLE_HTTP_DEV_TESTS === "1",
)("Combined IP and account throttle DEV acceptance", () => {
  it("blocks the fourth request before account throttling", async () => {
    loadEnvConfig(process.cwd(), true);

    assertDatabaseOperation(process.env, "development");

    expect(process.env.NODE_ENV).toBe("development");
    expect(process.env.VERCEL).toBeFalsy();
    expect(process.env.VERCEL_ENV).toBeFalsy();

    const base = "http://localhost:3000";

    expect([base, `${base}/`]).toContain(
      process.env.BETTER_AUTH_URL,
    );

    const { createAuthThrottleKey } =
      await import("./auth-throttle-key");

    const { db } = await import("./db");

    const emails = Array.from(
      { length: 4 },
      () => `throttle-ip-${randomUUID()}@example.invalid`,
    );

    const keys = emails.map((email) => createAuthThrottleKey(email));

    let cleanupAllowed = false;

    async function signIn(email: string) {
      return fetch(`${base}/api/auth/sign-in/email`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
        headers: {
          "Content-Type": "application/json",
          Origin: base,
        },
        body: JSON.stringify({
          email,
          password: "synthetic-http-ip-test-password",
        }),
      });
    }

    try {
      expect(await db.user.count({
        where: { email: { in: emails } },
      })).toBe(0);

      expect(await db.authThrottle.count({
        where: { key: { in: keys } },
      })).toBe(0);

      cleanupAllowed = true;

      console.log("Waiting for the initial IP window");

      await delay(11000);

      const startedAt = Date.now();

      for (let index = 0; index < 3; index++) {
        const response = await signIn(emails[index]);

        expect(response.status).toBe(401);

        const body = await response.json();

        expect(body.code)
          .toBe("INVALID_EMAIL_OR_PASSWORD");

        expect(body.token).toBeUndefined();

        console.log(
          `PASS: Request ${index + 1}/3 reached authentication`,
        );
      }

      const blocked = await signIn(emails[3]);

      expect(blocked.status).toBe(429);

      const retryAfter = Number(
        blocked.headers.get("x-retry-after"),
      );

      expect(Number.isInteger(retryAfter)).toBe(true);
      expect(retryAfter).toBeGreaterThan(0);
      expect(retryAfter).toBeLessThanOrEqual(10);

      const blockedBody = await blocked.json();

      expect(blockedBody.code)
        .not.toBe("TOO_MANY_REQUESTS");

      expect(blockedBody.token).toBeUndefined();

      expect(
        blocked.headers.get("set-cookie") ?? "",
      ).not.toMatch(/session_token/i);

      console.log("PASS: Fourth request blocked by IP limiter");
      console.log("PASS: Valid IP retry interval");
      console.log(
        `Initial request sequence: ${Date.now() - startedAt}ms`,
      );

      for (let index = 0; index < 3; index++) {
        const row =
          await db.authThrottle.findUniqueOrThrow({
            where: { key: keys[index] },
          });

        expect(row.count).toBe(1);
      }

      expect(await db.authThrottle.findUnique({
        where: { key: keys[3] },
      })).toBeNull();

      console.log("PASS: Three independent account counters");
      console.log("PASS: IP-blocked request did not consume account attempt");

      console.log("Waiting for IP window expiration");

      await delay(11000);

      const recovered = await signIn(emails[3]);

      expect(recovered.status).toBe(401);

      const recoveredBody = await recovered.json();

      expect(recoveredBody.code)
        .toBe("INVALID_EMAIL_OR_PASSWORD");

      expect(recoveredBody.token).toBeUndefined();

      const recoveredRow =
        await db.authThrottle.findUniqueOrThrow({
          where: { key: keys[3] },
        });

      expect(recoveredRow.count).toBe(1);

      for (let index = 0; index < 3; index++) {
        const row =
          await db.authThrottle.findUniqueOrThrow({
            where: { key: keys[index] },
          });

        expect(row.count).toBe(1);
      }

      expect(await db.user.count({
        where: { email: { in: emails } },
      })).toBe(0);

      console.log("PASS: IP limiter recovered naturally");
      console.log("PASS: Account throttling resumed");
      console.log("PASS: Other account counters unchanged");
      console.log("PASS: No users created");
    } finally {
      try {
        if (cleanupAllowed) {
          await db.authThrottle.deleteMany({
            where: { key: { in: keys } },
          });

          expect(await db.authThrottle.count({
            where: { key: { in: keys } },
          })).toBe(0);

          console.log("PASS: Synthetic throttle records removed");
        }
      } finally {
        await db.$disconnect();
      }
    }
  }, 150000);
});
